import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, test, vi } from "vitest";

import type { DB } from "@karakeep/db";
import { getInMemoryDB } from "@karakeep/db/drizzle";
import { bookmarkTags, bookmarks, users } from "@karakeep/db/schema";
import { BookmarkTypes } from "@karakeep/shared/types/bookmarks";
import {
  TAG_PALETTE,
  suggestTagColor,
} from "@karakeep/shared/utils/tagPalette";

import { connectTags } from "./tagging";

const holder = vi.hoisted(() => ({
  db: null as DB | null,
}));

vi.mock("@karakeep/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@karakeep/db")>();
  return {
    ...actual,
    get db() {
      return holder.db;
    },
  };
});

vi.mock("@karakeep/trpc/lib/ruleEngine", () => ({
  RuleEngine: {
    triggerOnEvent: vi.fn().mockResolvedValue(undefined),
  },
}));

describe("AI tagging tag colours", () => {
  let db: DB;

  beforeEach(() => {
    db = getInMemoryDB(true);
    holder.db = db;
  });

  test("newly created AI tags store the suggested palette colour", async () => {
    const [user] = await db
      .insert(users)
      .values({ name: "Test", email: "ai-colour@test.com" })
      .returning();
    const [bookmark] = await db
      .insert(bookmarks)
      .values({
        userId: user.id,
        type: BookmarkTypes.LINK,
        title: "AI colour test",
      })
      .returning();

    await connectTags(bookmark.id, ["ai-coloured-tag"], user.id);

    const tag = await db.query.bookmarkTags.findFirst({
      where: eq(bookmarkTags.userId, user.id),
    });

    expect(tag).toBeDefined();
    expect(tag!.color).toBe(suggestTagColor("ai-coloured-tag"));
    expect(tag!.color).not.toBeNull();
    expect(TAG_PALETTE.some((entry) => entry.bg === tag!.color)).toBe(true);
  });

  test("newly created AI tags skip a colour already in use for the user", async () => {
    const [user] = await db
      .insert(users)
      .values({ name: "Test", email: "ai-colour-skip@test.com" })
      .returning();
    const [bookmark] = await db
      .insert(bookmarks)
      .values({
        userId: user.id,
        type: BookmarkTypes.LINK,
        title: "AI colour skip test",
      })
      .returning();

    await db.insert(bookmarkTags).values({
      name: "books",
      color: "#a6b86e",
      userId: user.id,
    });

    await connectTags(bookmark.id, ["ai"], user.id);

    const tag = await db.query.bookmarkTags.findFirst({
      where: and(eq(bookmarkTags.userId, user.id), eq(bookmarkTags.name, "ai")),
    });

    expect(tag).toBeDefined();
    expect(tag!.color).toBe(TAG_PALETTE[212].bg);
  });
});
