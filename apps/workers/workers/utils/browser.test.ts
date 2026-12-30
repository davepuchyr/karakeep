import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import serverConfig from "@karakeep/shared/config";

import {
  getDefaultBrowserContext,
  markAttachedDefaultContext,
  reapStaleContexts,
  trackContext,
  untrackContext,
} from "./browser";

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
