import { describe, expect, it } from "vitest";

import {
  isPrivateBookmark,
  PRIVATE_QUERY_QUALIFIER,
  PRIVATE_TAG,
  withPrivacyFilter,
  withPrivacyFilterText,
} from "./privacy";

describe("withPrivacyFilter", () => {
  it("leaves the query untouched when private bookmarks are revealed", () => {
    const query = { listId: "l1", searchQuery: "foo" };
    expect(withPrivacyFilter(query, true)).toBe(query);
  });

  it("adds the negated tag qualifier when hidden, with no existing query", () => {
    expect(withPrivacyFilter({ listId: "l1" }, false)).toEqual({
      listId: "l1",
      searchQuery: PRIVATE_QUERY_QUALIFIER,
    });
  });

  it("merges into an existing search query", () => {
    expect(withPrivacyFilter({ searchQuery: "foo bar" }, false)).toEqual({
      searchQuery: `foo bar ${PRIVATE_QUERY_QUALIFIER}`,
    });
  });

  it("does not add the qualifier twice", () => {
    const already = {
      searchQuery: `foo ${PRIVATE_QUERY_QUALIFIER}`,
    };
    expect(withPrivacyFilter(already, false)).toBe(already);
  });

  it("exposes the tag name as the contract with the data", () => {
    expect(PRIVATE_TAG).toBe("private");
    expect(PRIVATE_QUERY_QUALIFIER).toBe("-tag:private");
  });
});

describe("withPrivacyFilterText", () => {
  it("leaves text untouched when revealed", () => {
    expect(withPrivacyFilterText("foo", true)).toBe("foo");
  });

  it("appends the qualifier to a free-text query", () => {
    expect(withPrivacyFilterText("foo", false)).toBe(
      `foo ${PRIVATE_QUERY_QUALIFIER}`,
    );
  });

  it("returns only the qualifier for an empty query", () => {
    expect(withPrivacyFilterText("", false)).toBe(PRIVATE_QUERY_QUALIFIER);
    expect(withPrivacyFilterText("   ", false)).toBe(PRIVATE_QUERY_QUALIFIER);
  });
});

describe("isPrivateBookmark", () => {
  it("is false without tags", () => {
    expect(isPrivateBookmark({})).toBe(false);
    expect(isPrivateBookmark({ tags: [] })).toBe(false);
  });

  it("is true when the private tag is present among others", () => {
    expect(
      isPrivateBookmark({
        tags: [{ name: "reading" }, { name: PRIVATE_TAG }],
      }),
    ).toBe(true);
  });
});
