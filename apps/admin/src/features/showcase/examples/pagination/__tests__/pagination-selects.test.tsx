// @vitest-environment jsdom
// The pagination examples with a select (c-pagination-12, 13 and 15), each the kit's Select: named for what it sets,
// showing its starting value, changing on a pick with focus back on its trigger, opening from the keyboard, and
// passing an axe scan with no console error.
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { Pagination12Example } from "@/features/showcase/examples/pagination/pagination-12";
import { Pagination13Example } from "@/features/showcase/examples/pagination/pagination-13";
import { Pagination15Example } from "@/features/showcase/examples/pagination/pagination-15";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

/** One example's select: its name, the value it starts on, every option, and one to pick. */
interface SelectCase {
  readonly example: string;
  readonly render: () => React.JSX.Element;
  readonly name: string;
  readonly initial: string;
  readonly options: readonly string[];
  readonly picked: string;
}

const CASES: readonly SelectCase[] = [
  {
    example: "c-pagination-12",
    render: Pagination12Example,
    name: "Rows per page",
    initial: "25",
    options: ["10", "25", "50", "100"],
    picked: "50",
  },
  {
    example: "c-pagination-13",
    render: Pagination13Example,
    name: "Go to page",
    initial: "Page 1",
    options: ["Page 1", "Page 2", "Page 3", "Page 4", "Page 5", "Page 6", "Page 7", "Page 8", "Page 9", "Page 10"],
    picked: "Page 7",
  },
  {
    example: "c-pagination-15",
    render: Pagination15Example,
    name: "Rows per page",
    initial: "10 / page",
    options: ["10 / page", "20 / page", "50 / page", "100 / page"],
    picked: "100 / page",
  },
];

/** The value a select's closed trigger shows (its own text, without the chevron). */
function shownValue(select: HTMLElement): string | undefined {
  return select.querySelector("[data-slot=select-value]")?.textContent;
}

/** Presses `option` the way a mouse does: Base UI's select commits only a click that started on the item. */
function pick(option: HTMLElement): void {
  act((): void => {
    fireEvent.pointerDown(option, { pointerType: "mouse", button: 0, isPrimary: true });
    fireEvent.click(option);
  });
}

afterEach((): void => {
  cleanup();
});

describe("the pagination examples' selects", (): void => {
  installJsdomUiShims();
  const errors = vi.fn();

  beforeEach((): void => {
    errors.mockReset();
    vi.spyOn(console, "error").mockImplementation(errors);
  });

  afterEach((): void => {
    vi.restoreAllMocks();
  });

  it.each(CASES)("$example lists its options and takes a pick, with focus back on the select", async (item: SelectCase) => {
    const Example = item.render;
    render(<Example />, { wrapper: UiKitTestProviders });
    const select = screen.getByRole("combobox", { name: item.name });
    expect(shownValue(select)).toBe(item.initial);

    fireEvent.click(select);
    expect(screen.getAllByRole("option").map((option: HTMLElement): string => option.textContent)).toEqual(item.options);
    pick(screen.getByRole("option", { name: item.picked }));

    expect(shownValue(select)).toBe(item.picked);
    await waitFor((): void => {
      expect(document.activeElement).toBe(select);
    });
    expect(errors).not.toHaveBeenCalled();
  });

  it.each(CASES)("$example opens from the keyboard and has no axe violations", async (item: SelectCase) => {
    const Example = item.render;
    const { container } = render(<Example />, { wrapper: UiKitTestProviders });
    const select = screen.getByRole("combobox", { name: item.name });

    select.focus();
    fireEvent.keyDown(select, { key: "ArrowDown" });
    expect(select.getAttribute("aria-expanded")).toBe("true");
    fireEvent.keyDown(select, { key: "Escape" });
    await waitFor((): void => {
      expect(select.getAttribute("aria-expanded")).toBe("false");
    });

    expect(await accessibilityViolations(container)).toEqual([]);
    expect(errors).not.toHaveBeenCalled();
  });
});
