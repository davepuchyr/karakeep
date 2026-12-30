import http from "node:http";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import serverConfig from "@karakeep/shared/config";

import type { CrawlContext } from "./common";

const mocks = vi.hoisted(() => ({
  connectOverCDP: vi.fn(),
  fetchWithProxy: vi.fn(),
  trackContext: vi.fn(),
  untrackContext: vi.fn(),
}));

vi.mock("patchright", async (importOriginal) => {
  const actual = await importOriginal<typeof import("patchright")>();
  return {
    ...actual,
    chromium: { ...actual.chromium, connectOverCDP: mocks.connectOverCDP },
  };
});

vi.mock("../../network", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../network")>();
  mocks.fetchWithProxy.mockImplementation(actual.fetchWithProxy);
  return { ...actual, fetchWithProxy: mocks.fetchWithProxy };
});

vi.mock("../utils/browser", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../utils/browser")>();
  return {
    ...actual,
    trackContext: mocks.trackContext,
    untrackContext: mocks.untrackContext,
  };
});

import { crawlPage, localCrawler } from "./localCrawler";

const TARGET_URL = "http://93.184.216.34/page";

interface FakePage {
  on: ReturnType<typeof vi.fn>;
  route: ReturnType<typeof vi.fn>;
  unrouteAll: ReturnType<typeof vi.fn>;
  setViewportSize: ReturnType<typeof vi.fn>;
  addInitScript: ReturnType<typeof vi.fn>;
  goto: ReturnType<typeof vi.fn>;
  waitForLoadState: ReturnType<typeof vi.fn>;
  waitForFunction: ReturnType<typeof vi.fn>;
  title: ReturnType<typeof vi.fn>;
  content: ReturnType<typeof vi.fn>;
  screenshot: ReturnType<typeof vi.fn>;
  pdf: ReturnType<typeof vi.fn>;
  setContent: ReturnType<typeof vi.fn>;
  close: ReturnType<typeof vi.fn>;
  isClosed: ReturnType<typeof vi.fn>;
  url: ReturnType<typeof vi.fn>;
  mainFrame: ReturnType<typeof vi.fn>;
  _routeHandlers: ((route: unknown) => Promise<void>)[];
  _emit: (event: string, ...args: unknown[]) => void;
}

function createFakePage(url = TARGET_URL): FakePage {
  const handlers = new Map<string, ((...args: unknown[]) => void)[]>();
  let closed = false;
  const routeHandlers: ((route: unknown) => Promise<void>)[] = [];
  const page: FakePage = {
    on: vi.fn((event: string, callback: (...args: unknown[]) => void) => {
      const list = handlers.get(event) ?? [];
      list.push(callback);
      handlers.set(event, list);
      return page;
    }),
    route: vi.fn(
      async (_pattern: string, handler: (route: unknown) => Promise<void>) => {
        routeHandlers.push(handler);
      },
    ),
    unrouteAll: vi.fn(async () => undefined),
    setViewportSize: vi.fn(async () => undefined),
    addInitScript: vi.fn(async () => undefined),
    goto: vi.fn(async () => ({ status: () => 200 })),
    waitForLoadState: vi.fn(async () => undefined),
    waitForFunction: vi.fn(async () => ({ jsonValue: async () => undefined })),
    title: vi.fn(async () => ""),
    content: vi.fn(async () => "<html><body>crawled</body></html>"),
    screenshot: vi.fn(async () => Buffer.from([0xff, 0xd8, 0xff])),
    pdf: vi.fn(async () => Buffer.from("%PDF-1.4")),
    setContent: vi.fn(async () => undefined),
    close: vi.fn(async () => {
      closed = true;
      page._emit("close");
    }),
    isClosed: vi.fn(() => closed),
    url: vi.fn(() => url),
    mainFrame: vi.fn(() => ({})),
    _routeHandlers: routeHandlers,
    _emit: (event: string, ...args: unknown[]) => {
      for (const callback of handlers.get(event) ?? []) {
        callback(...args);
      }
    },
  };
  return page;
}

function createFakeSession() {
  const session = {
    on: vi.fn(),
    send: vi.fn(async () => undefined),
    detach: vi.fn(async () => undefined),
  };
  session.on.mockReturnValue(session);
  return session;
}

function createFakeContext(page = createFakePage()) {
  const session = createFakeSession();
  const context = {
    newPage: vi.fn(async () => page),
    newCDPSession: vi.fn(async () => session),
    close: vi.fn(async () => undefined),
    addCookies: vi.fn(async () => undefined),
    cookies: vi.fn(async () => []),
    storageState: vi.fn(async () => ({ cookies: [], origins: [] })),
    _page: page,
    _session: session,
  };
  return context;
}

function createFakeBrowser(contexts: ReturnType<typeof createFakeContext>[]) {
  const freshContexts: ReturnType<typeof createFakeContext>[] = [];
  const browser = {
    contexts: vi.fn(() => contexts),
    newContext: vi.fn(async () => {
      const fresh = createFakeContext();
      freshContexts.push(fresh);
      return fresh;
    }),
    close: vi.fn(async () => undefined),
    on: vi.fn(),
    _freshContexts: freshContexts,
  };
  return browser;
}

function makeCtx(url = TARGET_URL): CrawlContext {
  return {
    jobId: "job1",
    bookmarkId: "bookmark1",
    userId: "user1",
    url,
    abortSignal: new AbortController().signal,
    runProxy: {
      httpProxy: undefined,
      httpsProxy: undefined,
      noProxy: undefined,
    },
    browserCrawlingEnabled: true,
    log: {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    },
  };
}

describe("localCrawler crawlPage", () => {
  const originalCrawler = { ...serverConfig.crawler };
  const originalAllowedInternalHostnames =
    serverConfig.allowedInternalHostnames;

  beforeEach(() => {
    mocks.connectOverCDP.mockReset();
    mocks.fetchWithProxy.mockClear();
    mocks.trackContext.mockClear();
    mocks.untrackContext.mockClear();
    Object.assign(serverConfig.crawler, {
      browserWebUrl: "http://127.0.0.1:9333",
      browserWebSocketUrl: undefined,
      browserConnectOnDemand: true,
      browserCookiePath: undefined,
      enableAutoconsent: false,
      enableAdblocker: false,
      storeScreenshot: false,
      storePdf: false,
      fullPageScreenshot: false,
      challengeWaitSec: 0,
      navigateTimeoutSec: 5,
      screenshotTimeoutSec: 2,
    });
  });

  afterEach(() => {
    Object.assign(serverConfig.crawler, originalCrawler);
    Object.assign(serverConfig, {
      allowedInternalHostnames: originalAllowedInternalHostnames,
    });
    vi.restoreAllMocks();
  });

  it("attaches to the default context, sets the viewport and installs page setup", async () => {
    const page = createFakePage();
    const context = createFakeContext(page);
    const browser = createFakeBrowser([context]);
    mocks.connectOverCDP.mockResolvedValueOnce(browser);
    const ctx = makeCtx();

    const result = await crawlPage(ctx, { forceStorePdf: false });

    expect(result).toMatchObject({
      htmlContent: "<html><body>crawled</body></html>",
      statusCode: 200,
      url: TARGET_URL,
    });
    expect(mocks.connectOverCDP).toHaveBeenCalledTimes(1);
    expect(mocks.connectOverCDP.mock.calls[0]?.[0]).toContain("127.0.0.1:9333");
    expect(browser.newContext).not.toHaveBeenCalled();
    expect(context.newPage).toHaveBeenCalledTimes(1);
    expect(page.setViewportSize).toHaveBeenCalledWith({
      width: 1440,
      height: 900,
    });
    expect(context.addCookies).not.toHaveBeenCalled();
    expect(context.storageState).not.toHaveBeenCalled();
    expect(context.cookies).not.toHaveBeenCalled();
    expect(page.goto).toHaveBeenCalledWith(
      TARGET_URL,
      expect.objectContaining({ waitUntil: "domcontentloaded" }),
    );

    // Page-level setup: redirect guard CDP session and request router.
    expect(context.newCDPSession).toHaveBeenCalledWith(page);
    expect(context._session.send).toHaveBeenCalledWith(
      "Fetch.enable",
      expect.objectContaining({ handleAuthRequests: true }),
    );
    expect(page.route).toHaveBeenCalledWith("**/*", expect.any(Function));

    const routeHandler = page._routeHandlers[0];
    const route = {
      request: () => ({
        url: () => "http://127.0.0.1:8080/admin",
        resourceType: () => "document",
        headers: () => ({}),
      }),
      abort: vi.fn(async () => undefined),
      fallback: vi.fn(async () => undefined),
    };
    await routeHandler?.(route);
    expect(route.abort).toHaveBeenCalledWith("blockedbyclient");

    // Cleanup: close the page and disconnect the on-demand client, never the
    // human browser's default context.
    expect(page.close).toHaveBeenCalledTimes(1);
    expect(context.close).not.toHaveBeenCalled();
    expect(browser.close).toHaveBeenCalledTimes(1);
    expect(mocks.trackContext).not.toHaveBeenCalled();
    expect(mocks.untrackContext).not.toHaveBeenCalled();
  });

  it("closes the page and never the default context on the crawl error path", async () => {
    const page = createFakePage();
    page.goto.mockRejectedValueOnce(new Error("navigation failed"));
    const context = createFakeContext(page);
    const browser = createFakeBrowser([context]);
    mocks.connectOverCDP.mockResolvedValueOnce(browser);
    const ctx = makeCtx();

    await expect(crawlPage(ctx, { forceStorePdf: false })).rejects.toThrow(
      "navigation failed",
    );
    expect(page.close).toHaveBeenCalledTimes(1);
    expect(context.close).not.toHaveBeenCalled();
    expect(browser.close).toHaveBeenCalledTimes(1);
    expect(mocks.trackContext).not.toHaveBeenCalled();
    expect(mocks.untrackContext).not.toHaveBeenCalled();
  });

  it("leaves the browser untouched when page.close() fails", async () => {
    const page = createFakePage();
    page.close.mockRejectedValueOnce(new Error("page already gone"));
    const context = createFakeContext(page);
    const browser = createFakeBrowser([context]);
    mocks.connectOverCDP.mockResolvedValueOnce(browser);
    const ctx = makeCtx();

    await expect(
      crawlPage(ctx, { forceStorePdf: false }),
    ).resolves.toMatchObject({ statusCode: 200 });
    expect(context.close).not.toHaveBeenCalled();
    expect(browser.close).toHaveBeenCalledTimes(1);
    expect(ctx.log.warn).toHaveBeenCalledWith(
      expect.stringContaining("page.close() failed"),
    );
  });

  it("fails with a clear error when the browser has no default context", async () => {
    const browser = createFakeBrowser([]);
    mocks.connectOverCDP.mockResolvedValueOnce(browser);
    const ctx = makeCtx();

    await expect(crawlPage(ctx, { forceStorePdf: false })).rejects.toThrow(
      /\[Crawler\] Browser has no default context/,
    );
    expect(browser.newContext).not.toHaveBeenCalled();
    expect(browser.close).toHaveBeenCalledTimes(1);
    expect(mocks.fetchWithProxy).not.toHaveBeenCalled();
  });

  it("keeps browserless mode when neither browser endpoint is configured", async () => {
    serverConfig.crawler.browserWebUrl = undefined;
    serverConfig.crawler.browserWebSocketUrl = undefined;
    Object.assign(serverConfig, { allowedInternalHostnames: ["127.0.0.1"] });
    const server = http.createServer((_req, res) => {
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end("<html><body>plain http</body></html>");
    });
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("failed to get a port");
    }
    const url = `http://127.0.0.1:${address.port}/`;
    try {
      const ctx = makeCtx(url);
      const result = await crawlPage(ctx, { forceStorePdf: false });
      expect(result.htmlContent).toContain("plain http");
      expect(result.statusCode).toBe(200);
      expect(result.screenshot).toBeUndefined();
      expect(mocks.connectOverCDP).not.toHaveBeenCalled();
      expect(ctx.log.info).toHaveBeenCalledWith(
        expect.stringContaining("browserless mode"),
      );
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it("screenshots a precrawled archive in a fresh offline context over CDP", async () => {
    serverConfig.crawler.storeScreenshot = true;
    const screenshot = Buffer.from([0x01, 0x02, 0x03]);
    const defaultContext = createFakeContext();
    const browser = createFakeBrowser([defaultContext]);
    browser.newContext.mockImplementationOnce(async () => {
      const freshPage = createFakePage("about:blank");
      freshPage.screenshot.mockResolvedValue(screenshot);
      const freshContext = createFakeContext(freshPage);
      browser._freshContexts.push(freshContext);
      return freshContext;
    });
    mocks.connectOverCDP.mockResolvedValueOnce(browser);
    const ctx = makeCtx("http://93.184.216.34/archive");

    const result = await localCrawler.fetchPage(ctx, {
      forceStorePdf: false,
      skipParseOnRetryableStatus: false,
      precrawledHtml: "<html><body>archive</body></html>",
      skipParse: true,
    });

    expect(result.screenshot).toBe(screenshot);
    expect(browser.newContext).toHaveBeenCalledWith(
      expect.objectContaining({
        offline: true,
        javaScriptEnabled: false,
      }),
    );
    expect(defaultContext.newPage).not.toHaveBeenCalled();
    const freshContext = browser._freshContexts[0];
    expect(freshContext?.newPage).toHaveBeenCalledTimes(1);
    expect(freshContext?.close).toHaveBeenCalledTimes(1);
    expect(browser.close).toHaveBeenCalledTimes(1);
    expect(mocks.trackContext).toHaveBeenCalledWith(ctx.jobId, freshContext);
  });
});
