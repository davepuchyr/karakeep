// @vitest-environment jsdom

import { beforeEach, describe, expect, it } from "vitest";

import { usePanesStore } from "./usePanesStore";

function reset() {
  usePanesStore.setState({ isDual: false, secondaryListId: null });
  window.history.replaceState({}, "", "/");
}

describe("usePanesStore", () => {
  beforeEach(reset);

  it("mirrors the routed list into pane B when entering dual mode", () => {
    window.history.replaceState({}, "", "/dashboard/lists/list-1");
    usePanesStore.getState().enterDual();

    expect(usePanesStore.getState().isDual).toBe(true);
    expect(usePanesStore.getState().secondaryListId).toBe("list-1");
  });

  it("never writes the pane state to the URL", () => {
    window.history.replaceState({}, "", "/dashboard/lists/list-1");
    usePanesStore.getState().enterDual();
    usePanesStore.getState().setSecondaryListId("list-2");
    usePanesStore.getState().exitDual();

    expect(window.location.pathname).toBe("/dashboard/lists/list-1");
    expect(window.location.search).toBe("");
  });

  it("is a true no-op when already dual (ADR-0012 D-3)", () => {
    window.history.replaceState({}, "", "/dashboard/lists/list-1");
    usePanesStore.getState().enterDual();
    usePanesStore.getState().setSecondaryListId("list-2");

    // A different routed list must not re-mirror pane B.
    window.history.replaceState({}, "", "/dashboard/lists/list-9");
    const before = usePanesStore.getState();
    usePanesStore.getState().enterDual();

    // Same state object: no listener fires and no re-render happens.
    expect(usePanesStore.getState()).toBe(before);
    expect(usePanesStore.getState().isDual).toBe(true);
    expect(usePanesStore.getState().secondaryListId).toBe("list-2");
  });

  it("keeps pane B's selection and only flips the layout when exiting", () => {
    window.history.replaceState({}, "", "/dashboard/lists/list-1");
    usePanesStore.getState().enterDual();
    usePanesStore.getState().setSecondaryListId("list-2");

    usePanesStore.getState().exitDual();

    expect(usePanesStore.getState().isDual).toBe(false);
    expect(usePanesStore.getState().secondaryListId).toBe("list-2");
  });
});
