import { LIST_SLOT_INDEX } from "@repo/ui-kit-logic";
// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { Stepper1Example } from "@/features/showcase/examples/stepper/stepper-1";
import { Stepper4Example } from "@/features/showcase/examples/stepper/stepper-4";

import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

/** The stepper's step buttons, in step order. */
function stepTabs(): HTMLElement[] {
  return screen.getAllByRole("button").filter((button) => button.getAttribute("data-slot") === "stepper-trigger");
}

function tabAt(slot: number): HTMLElement {
  const tab = stepTabs().at(slot);
  if (tab === undefined) {
    throw new Error(`Expected a step button at position ${String(slot)}`);
  }
  return tab;
}

describe("Stepper example interactions", (): void => {
  installJsdomUiShims();

  it("opens on step 2 and moves to the step whose trigger is clicked", (): void => {
    render(<Stepper1Example />, { wrapper: UiKitTestProviders });

    expect(tabAt(LIST_SLOT_INDEX.second).getAttribute("aria-current")).toBe("step");
    expect(screen.getByText("Step 2 content")).toBeTruthy();
    expect(tabAt(LIST_SLOT_INDEX.first).getAttribute("data-state")).toBe("completed");

    fireEvent.click(tabAt(LIST_SLOT_INDEX.fourth));

    expect(tabAt(LIST_SLOT_INDEX.fourth).getAttribute("aria-current")).toBe("step");
    expect(tabAt(LIST_SLOT_INDEX.second).getAttribute("aria-current")).toBeNull();
    expect(screen.getByText("Step 4 content")).toBeTruthy();
  });

  it("walks the steps with Previous and Next, disabling each at its end", (): void => {
    render(<Stepper4Example />, { wrapper: UiKitTestProviders });
    const previous = screen.getByRole("button", { name: "Previous" });
    const next = screen.getByRole("button", { name: "Next" });

    fireEvent.click(previous);
    expect(screen.getByText("Step 1 content")).toBeTruthy();
    expect(previous).toHaveProperty("disabled", true);

    fireEvent.click(next);
    fireEvent.click(next);
    fireEvent.click(next);
    expect(screen.getByText("Step 4 content")).toBeTruthy();
    expect(next).toHaveProperty("disabled", true);
    expect(tabAt(LIST_SLOT_INDEX.fourth).getAttribute("aria-current")).toBe("step");
  });
});
