// @vitest-environment jsdom
// The field example with a verification method (c-field-6): the kit's Select, named by its field label, starts on
// email, takes a pick with focus back on its trigger, opens from a press on the label and from the keyboard, and the
// example passes an axe scan with no console error.
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { Field6Example } from "@/features/showcase/examples/field/field-6";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

/** The verification method select, found by the name its field label gives it. */
function methodSelect(): HTMLElement {
  return screen.getByRole("combobox", { name: "Verification Method" });
}

/** The value a select's closed trigger shows (its own text, without the chevron). */
function shownValue(select: HTMLElement): string | undefined {
  return select.querySelector("[data-slot=select-value]")?.textContent;
}

afterEach((): void => {
  cleanup();
});

describe("the verification method field", (): void => {
  installJsdomUiShims();
  const errors = vi.fn();

  beforeEach((): void => {
    errors.mockReset();
    vi.spyOn(console, "error").mockImplementation(errors);
  });

  afterEach((): void => {
    vi.restoreAllMocks();
  });

  it("starts on email, lists the three methods and takes a pick, with focus back on the select", async () => {
    render(<Field6Example />, { wrapper: UiKitTestProviders });
    expect(shownValue(methodSelect())).toBe("Email Address");

    fireEvent.click(screen.getByText("Verification Method"));
    expect(methodSelect().getAttribute("aria-expanded")).toBe("true");
    expect(screen.getAllByRole("option").map((option: HTMLElement): string => option.textContent)).toEqual([
      "Email Address",
      "SMS Text Message",
      "Authenticator App",
    ]);

    const app = screen.getByRole("option", { name: "Authenticator App" });
    act((): void => {
      fireEvent.pointerDown(app, { pointerType: "mouse", button: 0, isPrimary: true });
      fireEvent.click(app);
    });

    expect(shownValue(methodSelect())).toBe("Authenticator App");
    await waitFor((): void => {
      expect(document.activeElement).toBe(methodSelect());
    });
    expect(errors).not.toHaveBeenCalled();
  });

  it("opens from the keyboard and has no axe violations", async () => {
    const { container } = render(<Field6Example />, { wrapper: UiKitTestProviders });

    methodSelect().focus();
    fireEvent.keyDown(methodSelect(), { key: "ArrowDown" });
    expect(methodSelect().getAttribute("aria-expanded")).toBe("true");
    fireEvent.keyDown(methodSelect(), { key: "Escape" });
    await waitFor((): void => {
      expect(methodSelect().getAttribute("aria-expanded")).toBe("false");
    });

    expect(await accessibilityViolations(container)).toEqual([]);
    expect(errors).not.toHaveBeenCalled();
  });
});
