// @vitest-environment jsdom

import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import SidebarBrand from "./SidebarBrand";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: React.PropsWithChildren<{ href: string }>) =>
    React.createElement("a", { href, ...rest }, children),
}));

vi.mock("@/components/KarakeepIcon", () => ({
  default: () => React.createElement("span", { "data-testid": "logo" }),
}));

describe("SidebarBrand", () => {
  afterEach(cleanup);

  it("renders one link to the bookmarks dashboard", () => {
    render(<SidebarBrand />);

    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute("href")).toBe("/dashboard/bookmarks");
    expect(screen.getByTestId("logo")).toBeTruthy();
  });
});
