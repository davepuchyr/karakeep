// Real-Chrome verification of the crawl path over CDP. Opt-in: the default
// unit suite mocks the browser endpoint. Run with:
//
//   KARAKEEP_TEST_CHROME_BIN=/usr/sbin/chromium-browser \
//     pnpm test --filter=@karakeep/workers -- localCrawler.realChrome.test.ts
//
// It launches a dedicated-profile Chromium with remote debugging, seeds a
// profile cookie and localStorage value, crawls a local page through
// crawlPage(), and checks the rendered page saw the profile's state, the crawl
// tab opened and closed, the default context count stayed 1 and Chrome
// survived the crawl.
import { spawn } from "node:child_process";
import { promises as fs, mkdtempSync } from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";

import { chromium } from "patchright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import serverConfig from "@karakeep/shared/config";

import type { CrawlContext } from "./common";
import { crawlPage } from "./localCrawler";

const chromeBin = process.env.KARAKEEP_TEST_CHROME_BIN;
const describeChrome = chromeBin ? describe : describe.skip;

async function freePort(): Promise<number> {
  const server = net.createServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("failed to allocate a port");
  }
  const { port } = address;
  await new Promise<void>((resolve) => server.close(() => resolve()));
  return port;
}

async function waitForChrome(port: number): Promise<void> {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (res.ok) {
        return;
      }
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("Chrome didn't start listening for CDP");
}

async function listPageIds(port: number): Promise<string[]> {
  const res = await fetch(`http://127.0.0.1:${port}/json/list`);
  const pages = (await res.json()) as { id: string; type: string }[];
  return pages
    .filter((page) => page.type === "page")
    .map((page) => page.id)
    .sort();
}

describeChrome("crawlPage over a real Chrome CDP profile", () => {
  let chromeProc: ReturnType<typeof spawn>;
  let chromePort: number;
  let server: http.Server;
  let serverUrl: string;
  let profileDir: string;
  const originalCrawler = { ...serverConfig.crawler };
  const originalAllowedHostnames = serverConfig.allowedInternalHostnames;

  beforeAll(async () => {
    chromePort = await freePort();
    profileDir = mkdtempSync(path.join(os.tmpdir(), "karakeep-cdp-profile-"));
    chromeProc = spawn(
      chromeBin!,
      [
        "--headless=new",
        "--no-sandbox",
        "--disable-gpu",
        "--no-first-run",
        "--no-default-browser-check",
        `--remote-debugging-port=${chromePort}`,
        `--user-data-dir=${profileDir}`,
        "about:blank",
      ],
      { stdio: "ignore" },
    );
    await waitForChrome(chromePort);

    const pageHtml = (script: string) =>
      `<!doctype html><html><body><script>${script}</script></body></html>`;
    server = http.createServer((req, res) => {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      if (req.url?.startsWith("/seed")) {
        res.end(pageHtml("document.body.textContent = 'seed';"));
        return;
      }
      setTimeout(() => {
        res.end(
          pageHtml(
            "document.body.textContent = 'C=' + document.cookie + '|LS=' + localStorage.getItem('tok');",
          ),
        );
      }, 400);
    });
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("failed to start the target server");
    }
    serverUrl = `http://127.0.0.1:${address.port}/`;
  });

  afterAll(async () => {
    Object.assign(serverConfig.crawler, originalCrawler);
    Object.assign(serverConfig, {
      allowedInternalHostnames: originalAllowedHostnames,
    });
    if (chromeProc) {
      chromeProc.kill("SIGKILL");
    }
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    if (profileDir) {
      await fs.rm(profileDir, { recursive: true, force: true });
    }
  });

  it("reads the default profile's cookie and localStorage, closes only the crawl tab, and leaves Chrome up", async () => {
    // Seed the dedicated profile: cookie + localStorage for the target host.
    const seedBrowser = await chromium.connectOverCDP(
      `http://127.0.0.1:${chromePort}`,
    );
    const defaultContext = seedBrowser.contexts()[0];
    expect(defaultContext).toBeDefined();
    await defaultContext.addCookies([
      {
        name: "human_session",
        value: "secret123",
        url: serverUrl,
      },
    ]);
    const pilot = await defaultContext.newPage();
    await pilot.goto(`${serverUrl}seed`, { waitUntil: "load" });
    await pilot.evaluate(() => localStorage.setItem("tok", "tok-abc-999"));
    await pilot.close();
    expect(seedBrowser.contexts()).toHaveLength(1);
    await seedBrowser.close();

    const pagesBefore = await listPageIds(chromePort);

    Object.assign(serverConfig.crawler, {
      browserWebUrl: `http://127.0.0.1:${chromePort}`,
      browserWebSocketUrl: undefined,
      browserConnectOnDemand: true,
      browserCookiePath: undefined,
      enableAutoconsent: false,
      enableAdblocker: false,
      storeScreenshot: false,
      storePdf: false,
      fullPageScreenshot: false,
      challengeWaitSec: 0,
      navigateTimeoutSec: 10,
      screenshotTimeoutSec: 5,
    });
    Object.assign(serverConfig, { allowedInternalHostnames: ["127.0.0.1"] });

    const ctx: CrawlContext = {
      jobId: "real-chrome",
      bookmarkId: "bookmark1",
      userId: "user1",
      url: `${serverUrl}target`,
      abortSignal: new AbortController().signal,
      runProxy: {
        httpProxy: undefined,
        httpsProxy: undefined,
        noProxy: undefined,
      },
      browserCrawlingEnabled: true,
      log: {
        info: () => undefined,
        warn: () => undefined,
        error: () => undefined,
      },
    };

    const crawlPromise = crawlPage(ctx, { forceStorePdf: false });

    // The crawl opens a visible tab in the default context while it runs.
    let pagesDuring: string[] = [];
    const deadline = Date.now() + 5_000;
    while (Date.now() < deadline) {
      pagesDuring = await listPageIds(chromePort);
      if (pagesDuring.length > pagesBefore.length) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    expect(pagesDuring.length).toBe(pagesBefore.length + 1);

    const result = await crawlPromise;
    expect(result.htmlContent).toContain("C=human_session=secret123");
    expect(result.htmlContent).toContain("LS=tok-abc-999");

    // The crawl tab closes; the profile's default context stays untouched.
    const pagesAfter = await listPageIds(chromePort);
    expect(pagesAfter).toEqual(pagesBefore);

    const checkBrowser = await chromium.connectOverCDP(
      `http://127.0.0.1:${chromePort}`,
    );
    expect(checkBrowser.contexts()).toHaveLength(1);
    await checkBrowser.close();

    // browser.close() only disconnects the client: Chrome keeps serving CDP.
    const version = await fetch(`http://127.0.0.1:${chromePort}/json/version`);
    expect(version.ok).toBe(true);
  }, 30_000);
});
