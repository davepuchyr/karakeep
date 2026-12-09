// @vitest-environment jsdom

import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { usePanesStore } from "@/lib/store/usePanesStore";

import GlobalNavItem from "./GlobalNavItem";

vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard/bookmarks",
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    onClick,
    ...rest
  }: React.PropsWithChildren<{
    href: string;
    onClick?: React.MouseEventHandler<HTMLAnchorElement>;
  }>) =>
    React.createElement(
      "a",
      {
        href,
        // jsdom would otherwise warn about navigating the document.
        onClick: (e: React.MouseEvent<HTMLAnchorElement>) => {
          e.preventDefault();
          onClick?.(e);
        },
        ...rest,
      },
      children,
    ),
}));

describe("GlobalNavItem", () => {
  beforeEach(() => {
    usePanesStore.setState({ isDual: false, secondaryListId: null });
  });

  afterEach(() => {
    cleanup();
  });

  it("ends dual mode on a plain primary click before navigating", () => {
    usePanesStore.setState({ isDual: true, secondaryListId: "list-1" });
    render(
      <ul>
        <GlobalNavItem
          name="Home"
          logo={<span>🏠</span>}
          path="/dashboard/bookmarks"
        />
      </ul>,
    );

    const link = screen.getByRole("link", { name: /Home/ });
    expect(link.getAttribute("href")).toBe("/dashboard/bookmarks");

    fireEvent.click(link);

    expect(usePanesStore.getState().isDual).toBe(false);
    expect(usePanesStore.getState().secondaryListId).toBe("list-1");
  });

  it("leaves dual mode alone on a modified click", () => {
    usePanesStore.setState({ isDual: true, secondaryListId: "list-1" });
    render(
      <ul>
        <GlobalNavItem
          name="Home"
          logo={<span>🏠</span>}
          path="/dashboard/bookmarks"
        />
      </ul>,
    );

    fireEvent.click(screen.getByRole("link", { name: /Home/ }), {
      metaKey: true,
    });

    expect(usePanesStore.getState().isDual).toBe(true);
  });
});
