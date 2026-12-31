// @vitest-environment jsdom
// Time picker example 8, a meeting's start and end. Picking a later start moves the end with it, and a cleared start
// leaves the end alone and asks for both times again.
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { TimePicker8Example } from "@/features/showcase/examples/time-picker/time-picker-8";

import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

beforeEach((): void => {
  installJsdomUiShims();
});

afterEach((): void => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function click(element: HTMLElement): void {
  act((): void => {
    fireEvent.pointerDown(element, { button: 0, pointerType: "mouse" });
    fireEvent.click(element);
  });
}

const status = (): string => screen.getByRole("status").textContent;

describe("TimePicker8Example", () => {
  it("keeps the meeting's length as the start moves, and asks again once the start is cleared", () => {
    render(<TimePicker8Example />, { wrapper: UiKitTestProviders });
    expect(status()).toBe("Duration: 1 h");

    click(screen.getByRole("button", { name: /^Start/u }));
    const [hours] = screen.getAllByRole("listbox");
    if (hours === undefined) {
      throw new Error("no hour column");
    }
    click(within(hours).getByRole("option", { name: "11" }));
    expect(status()).toBe("Duration: 1 h");

    click(screen.getByRole("button", { name: "Clear" }));
    expect(status()).toBe("Pick a start and an end time");
  });
});
