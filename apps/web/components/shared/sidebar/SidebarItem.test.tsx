// @vitest-environment jsdom

import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import SidebarItem from "./SidebarItem";

const mocks = vi.hoisted(() => ({ pathname: "/dashboard/lists/l-1" }));

vi.mock("next/navigation", () => ({
  usePathname: () => mocks.pathname,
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

function renderItem(
  props: Partial<React.ComponentProps<typeof SidebarItem>> = {},
) {
  return render(
    React.createElement(
      "ul",
      null,
      React.createElement(SidebarItem, {
        name: "Inbox",
        logo: React.createElement("span", null, "📥"),
        path: "/dashboard/lists/l-1",
        ...props,
      }),
    ),
  );
}

function row(): HTMLElement {
  return screen.getByRole("listitem");
}

describe("SidebarItem", () => {
  beforeEach(() => {
    mocks.pathname = "/dashboard/lists/l-1";
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("default mode renders a link and derives active state from the route", () => {
    renderItem();

    const link = screen.getByRole("link", { name: /Inbox/ });
    expect(link.getAttribute("href")).toBe("/dashboard/lists/l-1");
    expect(screen.queryByRole("button", { name: /Inbox/ })).toBeNull();
    expect(row().className).toContain("bg-accent/50");
  });

  it("default mode is inactive on a different route", () => {
    mocks.pathname = "/dashboard/lists/l-2";
    renderItem();

    expect(row().className).not.toContain("bg-accent/50");
  });

  it("controlled mode renders a keyboard-reachable button with an accessible name", () => {
    renderItem({ onSelect: vi.fn() });

    const button = screen.getByRole("button", { name: /Inbox/ });
    expect(button.tagName).toBe("BUTTON");
    expect(button.getAttribute("type")).toBe("button");
    expect(screen.queryByRole("link", { name: /Inbox/ })).toBeNull();
    // Native buttons are in the tab order; the row keeps its <li> wrapper.
    expect(button.closest("li")).toBe(row());
  });

  it("controlled mode calls onSelect instead of navigating", () => {
    const onSelect = vi.fn();
    renderItem({ onSelect });

    fireEvent.click(screen.getByRole("button", { name: /Inbox/ }));

    expect(onSelect).toHaveBeenCalledTimes(1);
    // The route is untouched: no anchor was rendered and the pathname is stable.
    expect(mocks.pathname).toBe("/dashboard/lists/l-1");
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("caller-supplied active overrides pathname detection", () => {
    mocks.pathname = "/dashboard/lists/l-1";
    renderItem({ onSelect: vi.fn(), active: false });
    expect(row().className).not.toContain("bg-accent/50");
    cleanup();

    mocks.pathname = "/elsewhere";
    renderItem({ onSelect: vi.fn(), active: true });
    expect(row().className).toContain("bg-accent/50");
  });

  it("fires onNavigate on a plain primary click", () => {
    const onNavigate = vi.fn();
    renderItem({ onNavigate });

    fireEvent.click(screen.getByRole("link", { name: /Inbox/ }));

    expect(onNavigate).toHaveBeenCalledTimes(1);
  });

  it("still renders a real link with its href when onNavigate is set", () => {
    renderItem({ onNavigate: vi.fn() });

    const link = screen.getByRole("link", { name: /Inbox/ });
    expect(link.getAttribute("href")).toBe("/dashboard/lists/l-1");
    expect(screen.queryByRole("button", { name: /Inbox/ })).toBeNull();
  });

  it.each([
    ["metaKey", { metaKey: true }],
    ["ctrlKey", { ctrlKey: true }],
    ["shiftKey", { shiftKey: true }],
    ["altKey", { altKey: true }],
    ["a non-primary button", { button: 1 }],
  ])("does not fire onNavigate with %s", (_label, init) => {
    const onNavigate = vi.fn();
    renderItem({ onNavigate });

    fireEvent.click(screen.getByRole("link", { name: /Inbox/ }), init);

    expect(onNavigate).not.toHaveBeenCalled();
  });

  it("keeps drop handlers and the drop highlight in button mode", () => {
    const onDrop = vi.fn();
    const onDragOver = vi.fn();
    const onDragEnter = vi.fn();
    const onDragLeave = vi.fn();
    renderItem({
      onSelect: vi.fn(),
      dropHighlight: true,
      onDrop,
      onDragOver,
      onDragEnter,
      onDragLeave,
    });

    const li = row();
    expect(li.className).toContain("ring-2");
    const dataTransfer = { getData: () => "bookmark-1", types: [] };
    fireEvent.drop(li, { dataTransfer });
    fireEvent.dragOver(li, { dataTransfer });
    fireEvent.dragEnter(li, { dataTransfer });
    fireEvent.dragLeave(li, { dataTransfer });

    expect(onDrop).toHaveBeenCalledTimes(1);
    expect(onDragOver).toHaveBeenCalledTimes(1);
    expect(onDragEnter).toHaveBeenCalledTimes(1);
    expect(onDragLeave).toHaveBeenCalledTimes(1);
  });
});
