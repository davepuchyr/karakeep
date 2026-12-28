// @vitest-environment jsdom

import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TAG_PALETTE } from "@karakeep/shared/utils/tagPalette";

import { TagColorPicker } from "./tag-color-picker";

vi.mock("@/lib/i18n/client", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

const COLUMNS = 20;

function swatch(index: number): HTMLElement {
  return screen.getByRole("radio", { name: TAG_PALETTE[index].bg });
}

function setOf(indices: number[]): ReadonlySet<string> {
  return new Set(indices.map((index) => TAG_PALETTE[index].bg));
}

describe("TagColorPicker disabled colours", () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
    const original = window.getComputedStyle.bind(window);
    vi.spyOn(window, "getComputedStyle").mockImplementation((el) => {
      const style = original(el);
      if (el instanceof HTMLElement && el.className.includes("grid-cols-[")) {
        Object.defineProperty(style, "gridTemplateColumns", {
          configurable: true,
          get: () => Array.from({ length: COLUMNS }, () => "22px").join(" "),
        });
      }
      return style;
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders in-use swatches disabled, non-selectable and not checkable", () => {
    const onChange = vi.fn();
    render(
      <TagColorPicker
        value={TAG_PALETTE[10].bg}
        onChange={onChange}
        disabledColors={setOf([0, 1])}
      />,
    );

    for (const index of [0, 1]) {
      const el = swatch(index);
      expect(el).toHaveProperty("disabled", true);
      expect(el.getAttribute("aria-checked")).toBe("false");
      expect(el.getAttribute("aria-label")).toBe(TAG_PALETTE[index].bg);
      expect(el.getAttribute("aria-description")).toBe("tags.color_in_use");
      expect(el.getAttribute("tabindex")).toBe("-1");
      fireEvent.click(el);
    }
    expect(onChange).not.toHaveBeenCalled();
  });

  it("never disables the selected swatch", () => {
    const onChange = vi.fn();
    render(
      <TagColorPicker
        value={TAG_PALETTE[2].bg}
        onChange={onChange}
        disabledColors={setOf([2, 3])}
      />,
    );

    const selected = swatch(2);
    expect(selected).not.toHaveProperty("disabled", true);
    expect(selected.getAttribute("aria-checked")).toBe("true");
    expect(selected.getAttribute("tabindex")).toBe("0");
    expect(swatch(3)).toHaveProperty("disabled", true);

    fireEvent.click(selected);
    expect(onChange).toHaveBeenCalledWith(TAG_PALETTE[2].bg);
  });

  it("puts the roving tab stop on the first enabled cell when the selection is unknown", () => {
    render(
      <TagColorPicker
        value={null}
        onChange={vi.fn()}
        disabledColors={setOf([0, 1])}
      />,
    );

    const stops = document.querySelectorAll('[tabindex="0"]');
    expect(stops).toHaveLength(1);
    expect(stops[0]).toBe(swatch(2));
  });

  it("skips disabled runs with Left/Right and stays put when none lies that way", () => {
    render(
      <TagColorPicker
        value={TAG_PALETTE[3].bg}
        onChange={vi.fn()}
        disabledColors={setOf([0, 1, 2, 4, 5])}
      />,
    );

    swatch(3).focus();
    fireEvent.keyDown(document.activeElement!, { key: "ArrowRight" });
    expect(document.activeElement).toBe(swatch(6));

    fireEvent.keyDown(document.activeElement!, { key: "ArrowLeft" });
    expect(document.activeElement).toBe(swatch(3));

    fireEvent.keyDown(document.activeElement!, { key: "ArrowLeft" });
    expect(document.activeElement).toBe(swatch(3));
  });

  it("skips disabled runs with Up/Down using the column count and stays put at the edge", () => {
    render(
      <TagColorPicker
        value={TAG_PALETTE[3].bg}
        onChange={vi.fn()}
        disabledColors={setOf([0, 23, 43])}
      />,
    );

    swatch(3).focus();
    fireEvent.keyDown(document.activeElement!, { key: "ArrowDown" });
    expect(document.activeElement).toBe(swatch(63));

    fireEvent.keyDown(document.activeElement!, { key: "ArrowUp" });
    expect(document.activeElement).toBe(swatch(3));

    fireEvent.keyDown(document.activeElement!, { key: "ArrowUp" });
    expect(document.activeElement).toBe(swatch(3));
  });

  it("Home and End land on the first and last enabled cells", () => {
    render(
      <TagColorPicker
        value={TAG_PALETTE[100].bg}
        onChange={vi.fn()}
        disabledColors={setOf([0, 1, 2, 590, 591, 592])}
      />,
    );

    swatch(100).focus();
    fireEvent.keyDown(document.activeElement!, { key: "Home" });
    expect(document.activeElement).toBe(swatch(3));

    fireEvent.keyDown(document.activeElement!, { key: "End" });
    expect(document.activeElement).toBe(swatch(589));
  });

  it("Home lands on No colour in the edit dialog", () => {
    render(
      <TagColorPicker
        value={TAG_PALETTE[100].bg}
        onChange={vi.fn()}
        includeNoColor
        disabledColors={setOf([0, 1, 2])}
      />,
    );

    swatch(100).focus();
    fireEvent.keyDown(document.activeElement!, { key: "Home" });
    expect(document.activeElement).toBe(
      screen.getByRole("radio", { name: "tags.no_color" }),
    );
  });

  it("renders an all-disabled grid with no No colour without throwing or a tab stop", () => {
    const onChange = vi.fn();
    render(
      <TagColorPicker
        value={null}
        onChange={onChange}
        includeNoColor={false}
        disabledColors={setOf(TAG_PALETTE.map((_, index) => index))}
      />,
    );

    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(TAG_PALETTE.length);
    expect(radios.every((radio) => (radio as HTMLButtonElement).disabled)).toBe(
      true,
    );
    expect(document.querySelectorAll('[tabindex="0"]')).toHaveLength(0);

    fireEvent.click(radios[0]);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("keeps the selected swatch enabled and tabbable when the palette is exhausted", () => {
    const onChange = vi.fn();
    render(
      <TagColorPicker
        value={TAG_PALETTE[211].bg}
        onChange={onChange}
        includeNoColor={false}
        disabledColors={setOf(TAG_PALETTE.map((entry, index) => index))}
      />,
    );

    const selected = swatch(211);
    expect(selected).not.toHaveProperty("disabled", true);
    expect(selected.getAttribute("tabindex")).toBe("0");
    expect(document.querySelectorAll('[tabindex="0"]')).toHaveLength(1);

    fireEvent.click(selected);
    expect(onChange).toHaveBeenCalledWith(TAG_PALETTE[211].bg);
  });
});
