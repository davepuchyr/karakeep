import { describe, expect, it } from "vitest";

import {
  BOOKMARK_DRAG_MIME,
  BOOKMARK_DRAG_SOURCE_MIME,
  parseBookmarkIds,
  readBookmarkDrag,
  serializeBookmarkIds,
} from "./bookmark-drag";

describe("bookmark drag payload", () => {
  it("round-trips a multi-select payload and its source list", () => {
    const raw = serializeBookmarkIds(["b1", "b2"]);
    expect(parseBookmarkIds(raw)).toEqual(["b1", "b2"]);

    const payload = readBookmarkDrag({
      dataTransfer: {
        getData: (type: string) =>
          type === BOOKMARK_DRAG_MIME
            ? raw
            : type === BOOKMARK_DRAG_SOURCE_MIME
              ? "l-work"
              : "",
      },
    });
    expect(payload).toEqual({
      bookmarkIds: ["b1", "b2"],
      sourceListId: "l-work",
    });
  });

  it("accepts the legacy single-id payload", () => {
    expect(parseBookmarkIds("b1")).toEqual(["b1"]);
  });

  it("treats an empty source as no list", () => {
    const payload = readBookmarkDrag({
      dataTransfer: { getData: () => "" },
    });
    expect(payload).toEqual({ bookmarkIds: [], sourceListId: null });
  });
});
