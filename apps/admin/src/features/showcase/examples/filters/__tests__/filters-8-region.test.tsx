// @vitest-environment jsdom
// The choice-controls example's region editor (c-filters-8), the kit's Select inside the value popover: the popover
// focuses its trigger, a pick commits and closes the popover with focus back on the chip, a new rule shows a
// placeholder until a region is picked, the keyboard opens the list, and the example passes an axe scan with no
// console error.
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { Filters8Example } from "@/features/showcase/examples/filters/filters-8";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

afterEach((): void => {
  cleanup();
});

/** Presses `option` the way a mouse does: Base UI's select commits only a click that started on the item. */
function pick(option: HTMLElement): void {
  act((): void => {
    fireEvent.pointerDown(option, { pointerType: "mouse", button: 0, isPrimary: true });
    fireEvent.click(option);
  });
}

/** The seeded Region chip's value segment, which shows the region picked. */
function regionValue(label: string): HTMLElement {
  const segment = screen.getAllByRole("button").find((button: HTMLElement): boolean => button.textContent === label);
  if (segment === undefined) {
    throw new Error(`no chip value reads ${label}`);
  }
  return segment;
}

/** Opens the Region chip's value popover from the segment reading `label`, and returns the region select in it. */
async function openRegion(label: string): Promise<HTMLElement> {
  act((): void => {
    fireEvent.click(regionValue(label));
  });
  const select = await screen.findByRole("combobox", { name: "Region" });
  await waitFor((): void => {
    expect(document.activeElement).toBe(select);
  });
  return select;
}

describe("the choice-controls example's region select", (): void => {
  installJsdomUiShims();
  const errors = vi.fn();

  beforeEach((): void => {
    errors.mockReset();
    vi.spyOn(console, "error").mockImplementation(errors);
  });

  afterEach((): void => {
    vi.restoreAllMocks();
  });

  it("commits a region, and closes the popover with focus back on the chip", async (): Promise<void> => {
    render(<Filters8Example />, { wrapper: UiKitTestProviders });

    const select = await openRegion("EMEA");
    expect(select.textContent).toContain("EMEA");
    fireEvent.click(select);
    expect(screen.getAllByRole("option").map((option: HTMLElement): string => option.textContent)).toEqual([
      "EMEA",
      "AMER",
      "APAC",
      "LATAM",
    ]);
    pick(screen.getByRole("option", { name: "APAC" }));

    await waitFor((): void => {
      expect(screen.queryByRole("combobox", { name: "Region" })).toBeNull();
    });
    await waitFor((): void => {
      expect(document.activeElement).toBe(regionValue("APAC"));
    });
    expect(errors).not.toHaveBeenCalled();
  });

  it("shows a placeholder for a new region rule until a region is picked", async (): Promise<void> => {
    render(<Filters8Example />, { wrapper: UiKitTestProviders });

    act((): void => {
      fireEvent.click(screen.getByRole("button", { name: /Add filter/u }));
    });
    act((): void => {
      fireEvent.click(screen.getByRole("option", { name: "Region" }));
    });
    act((): void => {
      fireEvent.click(screen.getByRole("option", { name: "is" }));
    });
    // The operator list's search box is a combobox named for the field too, so wait for the select's trigger.
    const trigger = (await screen.findByText("Pick a region")).closest<HTMLElement>("[data-slot=select-trigger]");
    if (trigger === null) {
      throw new Error("the placeholder sits in the region select's trigger");
    }
    expect(trigger.getAttribute("aria-label")).toBe("Region");

    fireEvent.click(trigger);
    pick(screen.getByRole("option", { name: "LATAM" }));
    await waitFor((): void => {
      expect(regionValue("LATAM")).toBeTruthy();
    });
    expect(errors).not.toHaveBeenCalled();
  });

  it("opens the list from the keyboard and has no axe violations", async (): Promise<void> => {
    const { container } = render(<Filters8Example />, { wrapper: UiKitTestProviders });

    const select = await openRegion("EMEA");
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
