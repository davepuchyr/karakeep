import type { ZBookmark } from "@karakeep/shared/types/bookmarks";

/**
 * Privacy is a tag, not a column (adr/0003). A bookmark carrying this tag is
 * excluded from list, count and search results by appending the negated search
 * qualifier below to the server-side query.
 *
 * This module is intentionally free of client-only imports: server components
 * (`app/dashboard/lists/[listId]/page.tsx`) import it to build the query. The
 * reveal store lives in `privacy-reveal.ts` so it can stay a Client Component.
 */
export const PRIVATE_TAG = "private";

/** The negated search qualifier that hides private bookmarks server-side. */
export const PRIVATE_QUERY_QUALIFIER = `-tag:${PRIVATE_TAG}`;

interface QueryWithSearch {
  searchQuery?: string | null;
  [key: string]: unknown;
}

/**
 * Merges the privacy qualifier into a search string. When private bookmarks
 * are hidden, `-tag:private` is appended; when they are revealed the string is
 * returned untouched.
 */
export function withPrivacyFilterText(text: string, reveal: boolean): string {
  if (reveal) {
    return text;
  }
  const current = text.trim();
  if (hasPrivacyQualifier(current)) {
    return text;
  }
  return current
    ? `${current} ${PRIVATE_QUERY_QUALIFIER}`
    : PRIVATE_QUERY_QUALIFIER;
}

/**
 * Applies the privacy filter to a search-backed query. When private bookmarks
 * are hidden, `-tag:private` is merged into `searchQuery`; when they are
 * revealed the query is returned untouched. The caller must pass the returned
 * query to the server so counts, cursors and pagination stay consistent.
 */
export function withPrivacyFilter<T extends QueryWithSearch>(
  query: T,
  reveal: boolean,
): T {
  if (reveal) {
    return query;
  }
  const current = query.searchQuery?.trim() ?? "";
  const next = withPrivacyFilterText(current, false);
  if (next === (query.searchQuery ?? "")) {
    return query;
  }
  return { ...query, searchQuery: next } as T;
}

function hasPrivacyQualifier(searchQuery: string): boolean {
  return searchQuery
    .split(/\s+/)
    .some((token) => token.toLowerCase() === PRIVATE_QUERY_QUALIFIER);
}

/** Whether a bookmark carries the `private` tag. */
export function isPrivateBookmark(
  bookmark: Pick<ZBookmark, "tags"> | { tags?: readonly { name: string }[] },
): boolean {
  return bookmark.tags?.some((tag) => tag.name === PRIVATE_TAG) ?? false;
}
