// @vitest-environment jsdom

import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { usePanesStore } from "@/lib/store/usePanesStore";

import DashboardShell from "./DashboardShell";

// Isolate the shell's branching: the pane machinery below `main` is exercised
// elsewhere and pulls in the whole bookmark grid.
vi.mock("@/components/dashboard/panes/DashboardPanes", () => ({
  default: ({ children }: React.PropsWithChildren) =>
    React.createElement("div", { "data-testid": "panes" }, children),
}));
vi.mock("@/components/dashboard/bookmarks/SecondaryBookmarksPane", () => ({
  default: () => null,
}));
vi.mock("@/components/dashboard/ErrorFallback", () => ({
  default: () => null,
}));
vi.mock("@/components/utils/ValidAccountCheck", () => ({
  default: () => null,
}));
vi.mock("@/components/ui/spinner", () => ({
  default: () => null,
}));

function stubMatchMedia(matches: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockImplementation((query: string) => ({
      matches,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
}

function renderShell() {
  return render(
    <DashboardShell
      header={<div data-testid="header" />}
      compactHeader={<div data-testid="compact-header" />}
      sidebar={<div data-testid="sidebar" />}
      secondarySidebar={<div data-testid="secondary-sidebar" />}
      sidebarBrand={<div data-testid="sidebar-brand" />}
      mobileSidebar={<div data-testid="mobile-sidebar" />}
      modal={null}
      demoBanner={null}
    >
      <div data-testid="page" />
    </DashboardShell>,
  );
}

describe("DashboardShell", () => {
  beforeEach(() => {
    usePanesStore.setState({ isDual: false, secondaryListId: null });
    stubMatchMedia(true);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("single mode renders the full-width header and no rails", () => {
    renderShell();

    expect(screen.getByTestId("header")).toBeTruthy();
    expect(screen.queryByTestId("compact-header")).toBeNull();
    expect(screen.getByTestId("sidebar")).toBeTruthy();
    expect(screen.queryByTestId("secondary-sidebar")).toBeNull();
    expect(screen.queryByTestId("sidebar-brand")).toBeNull();
    expect(screen.getByTestId("panes")).toBeTruthy();
  });

  it("dual mode renders the centre header, two brand rows and both rails", async () => {
    usePanesStore.setState({ isDual: true, secondaryListId: null });

    renderShell();

    expect(await screen.findByTestId("compact-header")).toBeTruthy();
    expect(screen.queryByTestId("header")).toBeNull();
    expect(screen.getByTestId("sidebar")).toBeTruthy();
    expect(screen.getByTestId("secondary-sidebar")).toBeTruthy();
    expect(screen.getAllByTestId("sidebar-brand")).toHaveLength(2);
  });

  it("dual mode is gated on the xl viewport even when the store says dual", async () => {
    stubMatchMedia(false);
    usePanesStore.setState({ isDual: true, secondaryListId: null });

    renderShell();

    expect(screen.getByTestId("header")).toBeTruthy();
    expect(screen.queryByTestId("compact-header")).toBeNull();
    expect(screen.queryByTestId("sidebar-brand")).toBeNull();
  });
});
