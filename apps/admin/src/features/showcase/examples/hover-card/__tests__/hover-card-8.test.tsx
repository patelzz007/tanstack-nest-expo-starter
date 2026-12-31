// @vitest-environment jsdom
// The release-notes hover card pages through the releases, and each end disables the way past it.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { HoverCard8Example } from "@/features/showcase/examples/hover-card/hover-card-8";

import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

/** Past the card's 100ms open delay. */
const OPEN_DELAY_MS = 200;

beforeEach((): void => {
  vi.useFakeTimers();
});

afterEach((): void => {
  cleanup();
  vi.useRealTimers();
});

describe("HoverCard8Example", (): void => {
  installJsdomUiShims();

  it("pages forward and back through the releases", async (): Promise<void> => {
    const { container } = render(<HoverCard8Example />, { wrapper: UiKitTestProviders });
    const trigger = container.querySelector("[data-slot=hover-card-trigger]") ?? document.body;
    fireEvent.pointerEnter(trigger, { pointerType: "mouse" });
    fireEvent.mouseEnter(trigger);
    fireEvent.focus(trigger);
    await act(async (): Promise<void> => {
      await vi.advanceTimersByTimeAsync(OPEN_DELAY_MS);
    });

    const previous = screen.getByRole("button", { name: "Previous release" });
    const next = screen.getByRole("button", { name: "Next release" });
    expect(previous).toHaveProperty("disabled", true);

    fireEvent.click(next);
    expect(previous).toHaveProperty("disabled", false);

    fireEvent.click(previous);
    expect(previous).toHaveProperty("disabled", true);
  });
});
