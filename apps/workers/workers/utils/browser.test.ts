import * as dns from "dns";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import serverConfig from "@karakeep/shared/config";
import logger from "@karakeep/shared/logger";

import {
  getDefaultBrowserContext,
  markAttachedDefaultContext,
  reapStaleContexts,
  startBrowserInstance,
  trackContext,
  untrackContext,
} from "./browser";

const mocks = vi.hoisted(() => ({
  connect: vi.fn(),
  connectOverCDP: vi.fn(),
}));

vi.mock("patchright", async (importOriginal) => {
  const actual = await importOriginal<typeof import("patchright")>();
  return {
    ...actual,
    chromium: {
      ...actual.chromium,
      connect: mocks.connect,
      connectOverCDP: mocks.connectOverCDP,
    },
  };
});

function fakeContext() {
  return { close: vi.fn(async () => undefined) };
}

describe("default browser context attachment", () => {
  const original = {
    jobTimeoutSec: serverConfig.crawler.jobTimeoutSec,
  };

  beforeEach(() => {
    // Keep the max context age small so tests don't need huge timestamps.
    serverConfig.crawler.jobTimeoutSec = 0;
  });

  afterEach(() => {
    serverConfig.crawler.jobTimeoutSec = original.jobTimeoutSec;
    vi.restoreAllMocks();
  });

  it("returns the browser's default context", () => {
    const context = fakeContext();
    const browser = { contexts: vi.fn(() => [context]) };
    expect(getDefaultBrowserContext(browser as never)).toBe(context);
  });

  it("throws a clear error when the browser has no default context", () => {
    const browser = { contexts: vi.fn(() => []) };
    expect(() => getDefaultBrowserContext(browser as never)).toThrow(
      "[Crawler] Browser has no default context",
    );
  });

  it("never tracks an attached default context", async () => {
    const defaultContext = fakeContext();
    markAttachedDefaultContext(defaultContext as never);
    const jobId = `default-${Date.now()}`;
    trackContext(jobId, defaultContext as never);

    await reapStaleContexts(Date.now() + 10_000_000);

    expect(defaultContext.close).not.toHaveBeenCalled();
  });

  describe("stale-context reaping", () => {
    it("closes stale tracked contexts but never the attached default context", async () => {
      const defaultContext = fakeContext();
      markAttachedDefaultContext(defaultContext as never);
      const jobId = `default-${Date.now()}`;
      trackContext(jobId, defaultContext as never);

      const trackedContext = fakeContext();
      const trackedJobId = `tracked-${Date.now()}`;
      trackContext(trackedJobId, trackedContext as never);

      const future = Date.now() + 10_000_000;
      await reapStaleContexts(future);

      expect(defaultContext.close).not.toHaveBeenCalled();
      expect(trackedContext.close).toHaveBeenCalledTimes(1);
      untrackContext(trackedJobId);
    });

    it("does not touch a context that is still within its timeout", async () => {
      const context = fakeContext();
      const jobId = `fresh-${Date.now()}`;
      trackContext(jobId, context as never);
      await reapStaleContexts(Date.now());
      expect(context.close).not.toHaveBeenCalled();
      untrackContext(jobId);
    });
  });
});

describe("startBrowserInstance", () => {
  const original = {
    browserWebUrl: serverConfig.crawler.browserWebUrl,
    browserWebSocketUrl: serverConfig.crawler.browserWebSocketUrl,
  };

  beforeEach(() => {
    mocks.connect.mockReset();
    mocks.connectOverCDP.mockReset();
    vi.spyOn(dns.promises, "lookup").mockResolvedValue({
      address: "127.0.0.1",
      family: 4,
    } as never);
    serverConfig.crawler.browserWebUrl = undefined;
    serverConfig.crawler.browserWebSocketUrl = undefined;
  });

  afterEach(() => {
    serverConfig.crawler.browserWebUrl = original.browserWebUrl;
    serverConfig.crawler.browserWebSocketUrl = original.browserWebSocketUrl;
    vi.restoreAllMocks();
  });

  it("restores the browser's own download behavior after connectOverCDP", async () => {
    serverConfig.crawler.browserWebUrl = "http://127.0.0.1:9222";
    const session = {
      send: vi.fn(async (_method: string, _params?: unknown) => undefined),
    };
    const browser = {
      newBrowserCDPSession: vi.fn(async () => session),
    };
    mocks.connectOverCDP.mockResolvedValue(browser);

    const result = await startBrowserInstance();

    expect(result).toBe(browser);
    expect(mocks.connectOverCDP).toHaveBeenCalledTimes(1);
    expect(browser.newBrowserCDPSession).toHaveBeenCalledTimes(1);
    expect(session.send).toHaveBeenCalledTimes(1);
    expect(session.send).toHaveBeenCalledWith("Browser.setDownloadBehavior", {
      behavior: "default",
    });
    const params = session.send.mock.calls[0][1] as Record<string, unknown>;
    expect(params).not.toHaveProperty("browserContextId");
    expect(Object.keys(params)).toEqual(["behavior"]);
    expect(mocks.connectOverCDP.mock.invocationCallOrder[0]).toBeLessThan(
      browser.newBrowserCDPSession.mock.invocationCallOrder[0],
    );
    expect(
      browser.newBrowserCDPSession.mock.invocationCallOrder[0],
    ).toBeLessThan(session.send.mock.invocationCallOrder[0]);
  });

  it("does not touch download behavior when connecting over the websocket", async () => {
    serverConfig.crawler.browserWebSocketUrl = "ws://127.0.0.1:9222";
    const browser = {
      newBrowserCDPSession: vi.fn(),
      contexts: vi.fn(() => []),
    };
    mocks.connect.mockResolvedValue(browser);

    const result = await startBrowserInstance();

    expect(result).toBe(browser);
    expect(mocks.connect).toHaveBeenCalledTimes(1);
    expect(mocks.connectOverCDP).not.toHaveBeenCalled();
    expect(browser.newBrowserCDPSession).not.toHaveBeenCalled();
    expect(browser.contexts).not.toHaveBeenCalled();
  });

  it("resets the emulated media on existing and newly adopted pages after connectOverCDP", async () => {
    serverConfig.crawler.browserWebUrl = "http://127.0.0.1:9222";
    const fakePage1 = {
      emulateMedia: vi.fn(async (_options?: unknown) => undefined),
    };
    const fakePage2 = {
      emulateMedia: vi.fn(async (_options?: unknown) => undefined),
    };
    const context = {
      pages: vi.fn(() => [fakePage1]),
      on: vi.fn(),
    };
    const session = {
      send: vi.fn(async (_method: string, _params?: unknown) => undefined),
    };
    const browser = {
      newBrowserCDPSession: vi.fn(async () => session),
      contexts: vi.fn(() => [context]),
    };
    mocks.connectOverCDP.mockResolvedValue(browser);

    const result = await startBrowserInstance();

    const expectedMedia = {
      colorScheme: null,
      reducedMotion: null,
      forcedColors: null,
      contrast: null,
    };
    expect(result).toBe(browser);
    expect(fakePage1.emulateMedia).toHaveBeenCalledTimes(1);
    expect(fakePage1.emulateMedia).toHaveBeenCalledWith(expectedMedia);
    expect(context.on).toHaveBeenCalledWith("page", expect.any(Function));
    const handler = context.on.mock.calls[0][1] as (page: unknown) => unknown;
    await handler(fakePage2);
    expect(fakePage2.emulateMedia).toHaveBeenCalledWith(expectedMedia);

    // The download-behavior restore still runs after connect.
    expect(browser.newBrowserCDPSession).toHaveBeenCalledTimes(1);
    expect(session.send).toHaveBeenCalledWith("Browser.setDownloadBehavior", {
      behavior: "default",
    });
    expect(mocks.connectOverCDP.mock.invocationCallOrder[0]).toBeLessThan(
      browser.newBrowserCDPSession.mock.invocationCallOrder[0],
    );
    expect(
      browser.newBrowserCDPSession.mock.invocationCallOrder[0],
    ).toBeLessThan(session.send.mock.invocationCallOrder[0]);
  });

  it("still returns the browser when resetting a page's emulated media fails", async () => {
    serverConfig.crawler.browserWebUrl = "http://127.0.0.1:9222";
    const fakePage = {
      emulateMedia: vi.fn(async () => {
        throw new Error("media boom");
      }),
    };
    const context = {
      pages: vi.fn(() => [fakePage]),
      on: vi.fn(),
    };
    const session = {
      send: vi.fn(async (_method: string, _params?: unknown) => undefined),
    };
    const browser = {
      newBrowserCDPSession: vi.fn(async () => session),
      contexts: vi.fn(() => [context]),
    };
    mocks.connectOverCDP.mockResolvedValue(browser);
    const warnSpy = vi.spyOn(logger, "warn").mockReturnValue(logger as never);

    await expect(startBrowserInstance()).resolves.toBe(browser);
    expect(fakePage.emulateMedia).toHaveBeenCalledTimes(1);
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining(
        "[Crawler] Failed to reset the page's emulated media",
      ),
    );
  });

  it("still returns the browser when there is no default context", async () => {
    serverConfig.crawler.browserWebUrl = "http://127.0.0.1:9222";
    const session = {
      send: vi.fn(async (_method: string, _params?: unknown) => undefined),
    };
    const browser = {
      newBrowserCDPSession: vi.fn(async () => session),
      contexts: vi.fn(() => []),
    };
    mocks.connectOverCDP.mockResolvedValue(browser);
    const warnSpy = vi.spyOn(logger, "warn").mockReturnValue(logger as never);

    await expect(startBrowserInstance()).resolves.toBe(browser);
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining(
        "[Crawler] Failed to reset the browser's emulated media",
      ),
    );
  });

  it("still returns the browser when creating the CDP session fails", async () => {
    serverConfig.crawler.browserWebUrl = "http://127.0.0.1:9222";
    const browser = {
      newBrowserCDPSession: vi
        .fn()
        .mockRejectedValue(new Error("session boom")),
    };
    mocks.connectOverCDP.mockResolvedValue(browser);
    const warnSpy = vi.spyOn(logger, "warn").mockReturnValue(logger as never);

    await expect(startBrowserInstance()).resolves.toBe(browser);
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining(
        "[Crawler] Failed to restore the browser's download behavior",
      ),
    );
  });

  it("still returns the browser when sending the restore command fails", async () => {
    serverConfig.crawler.browserWebUrl = "http://127.0.0.1:9222";
    const session = {
      send: vi.fn(async () => {
        throw new Error("send boom");
      }),
    };
    const browser = {
      newBrowserCDPSession: vi.fn(async () => session),
    };
    mocks.connectOverCDP.mockResolvedValue(browser);
    const warnSpy = vi.spyOn(logger, "warn").mockReturnValue(logger as never);

    await expect(startBrowserInstance()).resolves.toBe(browser);
    expect(session.send).toHaveBeenCalledTimes(1);
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining(
        "[Crawler] Failed to restore the browser's download behavior",
      ),
    );
  });

  it("propagates connectOverCDP failures", async () => {
    serverConfig.crawler.browserWebUrl = "http://127.0.0.1:9222";
    mocks.connectOverCDP.mockRejectedValue(new Error("connect boom"));

    await expect(startBrowserInstance()).rejects.toThrow("connect boom");
  });
});
