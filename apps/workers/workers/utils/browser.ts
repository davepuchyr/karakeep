// Manages the shared browser environment used by the crawler: the global
// browser connection (and its reconnect-on-disconnect loop), the adblocker,
// the cookie jar loaded from disk, and the tracking/reaping of browser
// contexts so leaked ones eventually get closed.
import * as dns from "dns";
import { promises as fs } from "fs";
import { createRequire } from "node:module";
import * as path from "node:path";
import * as os from "os";
import { PlaywrightBlocker } from "@ghostery/adblocker-playwright";
import { Mutex } from "async-mutex";
// patchright is a drop-in Playwright fork that drives Chrome without enabling
// the CDP Runtime domain, the most widely checked automation signal.
import { Browser, BrowserContext, chromium, Page } from "patchright";
import { z } from "zod";

import serverConfig from "@karakeep/shared/config";
import logger from "@karakeep/shared/logger";
import { setUrlHostnameFromResolvedAddress } from "@karakeep/shared/utils/url";
import { tryCatch } from "@karakeep/shared/tryCatch";

import { exitAbortController } from "../../exit";
import { fetchWithProxy } from "../../network";
import { raceWith, timeoutRace } from "../../utils";
import { loadAutoconsent } from "./autoconsent";
import { redactUrlCredentials } from "./crawlerUtils";

interface Cookie {
  name: string;
  value: string;
  domain?: string;
  path?: string;
  expires?: number;
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: "Strict" | "Lax" | "None";
}

const cookieSchema = z.object({
  name: z.string(),
  value: z.string(),
  domain: z.string().optional(),
  path: z.string().optional(),
  expires: z.number().optional(),
  httpOnly: z.boolean().optional(),
  secure: z.boolean().optional(),
  sameSite: z.enum(["Strict", "Lax", "None"]).optional(),
});

const cookiesSchema = z.array(cookieSchema);

let globalBrowser: Browser | undefined;
let globalBlocker: PlaywrightBlocker | undefined;
// Global variable to store parsed cookies
let globalCookies: Cookie[] = [];
// Guards the interactions with the browser instance.
// This is needed given that most of the browser APIs are async.
const browserMutex = new Mutex();

// Tracks active browser contexts so we can reap leaked ones.
const activeContexts = new Map<
  string,
  { context: BrowserContext; createdAt: number }
>();

// Contexts the crawler attached to instead of creating (the human browser's
// default context). They must never be tracked or reaped, because closing one
// closes the human's window set.
const attachedDefaultContexts = new WeakSet<BrowserContext>();

export const CONTEXT_CLOSE_TIMEOUT_MS = 10_000;
export const PAGE_CLOSE_TIMEOUT_MS = 5_000;

export function getGlobalBrowser(): Browser | undefined {
  return globalBrowser;
}

export function getGlobalBlocker(): PlaywrightBlocker | undefined {
  return globalBlocker;
}

export function getGlobalCookies(): Cookie[] {
  return globalCookies;
}

/**
 * Returns the connected browser's default profile context. Crawls attach to
 * it so their pages open as tabs in the browser's existing window and run with
 * the profile's cookies, localStorage and network.
 */
export function getDefaultBrowserContext(browser: Browser): BrowserContext {
  const context = browser.contexts()[0];
  if (!context) {
    throw new Error("[Crawler] Browser has no default context");
  }
  return context;
}

export function markAttachedDefaultContext(context: BrowserContext): void {
  attachedDefaultContexts.add(context);
}

export function trackContext(jobId: string, context: BrowserContext): void {
  // Never track an attached default context: the reaper would close the
  // human's browser windows.
  if (attachedDefaultContexts.has(context)) {
    return;
  }
  activeContexts.set(jobId, { context, createdAt: Date.now() });
}

export function untrackContext(jobId: string): void {
  activeContexts.delete(jobId);
}

/**
 * Reaps browser contexts that have been open longer than the max job timeout.
 * This is a safety net for cases where context.close() hangs or is never called.
 * Returns after processing the current tracked contexts so tests can run one
 * pass deterministically.
 */
export async function reapStaleContexts(now = Date.now()): Promise<void> {
  const maxContextAgeMs =
    (serverConfig.crawler.jobTimeoutSec + 30) * 1000 +
    60_000 * 5; /* 5 minutes buffer */
  for (const [id, entry] of activeContexts) {
    // The human browser's attached default context is owned by the human.
    if (attachedDefaultContexts.has(entry.context)) {
      activeContexts.delete(id);
      continue;
    }
    if (now - entry.createdAt <= maxContextAgeMs) {
      continue;
    }
    logger.warn(
      `[Crawler] Reaping stale browser context for job ${id} (age: ${Math.round((now - entry.createdAt) / 1000)}s)`,
    );
    const contextClosed = await raceWith<boolean>(
      entry.context
        .close()
        .then(() => true)
        .catch((e: unknown) => {
          logger.warn(
            `[Crawler] Failed to close stale context for job ${id}: ${e}`,
          );
          return true;
        }),
      timeoutRace<boolean>(CONTEXT_CLOSE_TIMEOUT_MS, () => false),
    );
    // Protect against deleting a newer context if the job id gets reused.
    if (!contextClosed) {
      logger.warn(
        `[Crawler] Timed out closing stale context for job ${id} — keeping in active set for retry`,
      );
      continue;
    }
    if (activeContexts.get(id) === entry) {
      activeContexts.delete(id);
    }
  }
}

function startContextReaper() {
  const intervalId = setInterval(() => {
    void reapStaleContexts().catch((e: unknown) => {
      logger.error(
        `[Crawler] caught an unexpected error while reaping stale browser contexts: ${e}`,
      );
    });
  }, 60_000 * 5);
  exitAbortController.signal.addEventListener(
    "abort",
    () => clearInterval(intervalId),
    {
      once: true,
    },
  );
}

/**
 * The user agent to send when connecting to a remote Playwright server.
 * Playwright servers (and browserless, which picks the server version to run
 * from it) read the client's version from a `Playwright/<x.y.z>` user agent,
 * but patchright's version carries a "v" prefix ("v1.59.4") that defeats both:
 * browserless falls back to its newest, protocol-incompatible Playwright and
 * every crawl hangs. Advertise the bare Playwright version patchright tracks.
 */
function getPlaywrightClientUserAgent(): string {
  const { version } = createRequire(import.meta.url)(
    "patchright/package.json",
  ) as { version: string };
  return `Playwright/${version.replace(/^v/, "")}`;
}

export async function startBrowserInstance() {
  if (serverConfig.crawler.browserWebSocketUrl) {
    logger.info(
      `[Crawler] Connecting to existing browser websocket address: ${redactUrlCredentials(serverConfig.crawler.browserWebSocketUrl)}`,
    );
    return await chromium.connect(serverConfig.crawler.browserWebSocketUrl, {
      timeout: 5000,
      headers: { "User-Agent": getPlaywrightClientUserAgent() },
    });
  } else if (serverConfig.crawler.browserWebUrl) {
    logger.info(
      `[Crawler] Connecting to existing browser instance: ${redactUrlCredentials(serverConfig.crawler.browserWebUrl)}`,
    );

    const webUrl = new URL(serverConfig.crawler.browserWebUrl);
    const { address } = await dns.promises.lookup(webUrl.hostname);
    setUrlHostnameFromResolvedAddress(webUrl, address);
    logger.info(
      `[Crawler] Successfully resolved IP address, new address: ${redactUrlCredentials(webUrl.toString())}`,
    );

    const browser = await chromium.connectOverCDP(webUrl.toString(), {
      timeout: 5000,
    });
    // Playwright's connectOverCDP sends Browser.setDownloadBehavior allowAndName
    // into the worker's /tmp/playwright-artifacts-* for the default context,
    // breaking the human's own Downloads. Hand download handling back to the browser.
    try {
      const cdp = await browser.newBrowserCDPSession();
      await cdp.send("Browser.setDownloadBehavior", { behavior: "default" });
    } catch (e) {
      logger.warn(
        `[Crawler] Failed to restore the browser's download behavior: ${e}`,
      );
    }
    // Playwright's connectOverCDP applies a default "light" color-scheme
    // emulation to the default context's pages (existing and newly adopted),
    // overriding the browser's own prefers-color-scheme. Reset the emulated
    // media so pages fall back to the browser's real preference.
    try {
      const context = getDefaultBrowserContext(browser);
      const resetMedia = (page: Page) =>
        page
          .emulateMedia({
            colorScheme: null,
            reducedMotion: null,
            forcedColors: null,
            contrast: null,
          })
          .catch((e) => {
            logger.warn(
              `[Crawler] Failed to reset the page's emulated media: ${e}`,
            );
          });
      for (const page of context.pages()) await resetMedia(page);
      context.on("page", resetMedia);
    } catch (e) {
      logger.warn(
        `[Crawler] Failed to reset the browser's emulated media: ${e}`,
      );
    }
    return browser;
  } else {
    logger.info(`Running in browserless mode`);
    return undefined;
  }
}

async function launchBrowser() {
  globalBrowser = undefined;
  await browserMutex.runExclusive(async () => {
    const globalBrowserResult = await tryCatch(startBrowserInstance());
    if (globalBrowserResult.error) {
      logger.error(
        `[Crawler] Failed to connect to the browser instance, will retry in 5 secs: ${globalBrowserResult.error.stack}`,
      );
      if (exitAbortController.signal.aborted) {
        logger.info("[Crawler] We're shutting down so won't retry.");
        return;
      }
      setTimeout(() => {
        launchBrowser();
      }, 5000);
      return;
    }
    globalBrowser = globalBrowserResult.data;
    globalBrowser?.on("disconnected", () => {
      if (exitAbortController.signal.aborted) {
        logger.info(
          "[Crawler] The Playwright browser got disconnected. But we're shutting down so won't restart it.",
        );
        return;
      }
      logger.info(
        "[Crawler] The Playwright browser got disconnected. Will attempt to launch it again.",
      );
      launchBrowser();
    });
  });
}

async function loadAdblocker(): Promise<void> {
  if (!serverConfig.crawler.enableAdblocker) {
    return;
  }
  logger.info("[crawler] Loading adblocker ...");
  const globalBlockerResult = await tryCatch(
    PlaywrightBlocker.fromPrebuiltFull(fetchWithProxy, {
      path: path.join(os.tmpdir(), "karakeep_adblocker.bin"),
      read: fs.readFile,
      write: fs.writeFile,
    }),
  );
  if (globalBlockerResult.error) {
    logger.error(
      `[crawler] Failed to load adblocker. Will not be blocking ads: ${globalBlockerResult.error}`,
    );
  } else {
    globalBlocker = globalBlockerResult.data;
  }
}

async function loadCookiesFromFile(): Promise<void> {
  try {
    const path = serverConfig.crawler.browserCookiePath;
    if (!path) {
      logger.info(
        "[Crawler] Not defined in the server configuration BROWSER_COOKIE_PATH",
      );
      return;
    }
    const data = await fs.readFile(path, "utf8");
    const cookies = JSON.parse(data);
    globalCookies = cookiesSchema.parse(cookies);
  } catch (error) {
    logger.error("Failed to read or parse cookies file:", error);
    if (error instanceof z.ZodError) {
      logger.error("[Crawler] Invalid cookie file format:", error.issues);
    } else {
      logger.error("[Crawler] Failed to read or parse cookies file:", error);
    }
    throw error;
  }
}

/**
 * One-time setup of the crawler's browser environment: adblocker, the shared
 * browser connection (unless connecting on demand), cookies, and the
 * stale-context reaper.
 */
export async function initializeBrowserEnvironment(): Promise<void> {
  await loadAdblocker();
  loadAutoconsent();
  if (!serverConfig.crawler.browserConnectOnDemand) {
    await launchBrowser();
  } else {
    logger.info(
      "[Crawler] Browser connect on demand is enabled, won't proactively start the browser instance",
    );
  }
  await loadCookiesFromFile();
  startContextReaper();
}
