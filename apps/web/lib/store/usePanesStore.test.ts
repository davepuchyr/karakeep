// @vitest-environment jsdom

import { beforeEach, describe, expect, it } from "vitest";

import { usePanesStore } from "./usePanesStore";

function reset() {
  usePanesStore.setState({ isDual: false, secondaryListId: null });
  window.history.replaceState({}, "", "/");
}

describe("usePanesStore", () => {
  beforeEach(reset);

  it("mirrors the routed list into pane B when enabling", () => {
    window.history.replaceState({}, "", "/dashboard/lists/list-1");
    usePanesStore.getState().toggleDual();

    expect(usePanesStore.getState().isDual).toBe(true);
    expect(usePanesStore.getState().secondaryListId).toBe("list-1");
  });

  it("never writes the pane state to the URL", () => {
    window.history.replaceState({}, "", "/dashboard/lists/list-1");
    usePanesStore.getState().toggleDual();
    usePanesStore.getState().setSecondaryListId("list-2");

    expect(window.location.pathname).toBe("/dashboard/lists/list-1");
    expect(window.location.search).toBe("");
  });

  it("keeps pane B's selection and only flips the layout when disabling", () => {
    window.history.replaceState({}, "", "/dashboard/lists/list-1");
    usePanesStore.getState().toggleDual();
    usePanesStore.getState().setSecondaryListId("list-2");

    usePanesStore.getState().toggleDual();

    expect(usePanesStore.getState().isDual).toBe(false);
    expect(usePanesStore.getState().secondaryListId).toBe("list-2");
  });
});
