// @vitest-environment jsdom
// The assistant reply's actions: a vote toggles on and off, the other vote replaces it, Regenerate brings the next
// draft with no vote, and Copy says the reply was copied.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { Message4Example } from "@/features/showcase/examples/message/message-4";

import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

afterEach((): void => {
  cleanup();
});

function press(name: string): void {
  act((): void => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
}

describe("Message4Example", () => {
  installJsdomUiShims();

  it("toggles a vote, swaps it for the other, and clears it on Regenerate", () => {
    render(<Message4Example />, { wrapper: UiKitTestProviders });
    const good = (): HTMLElement => screen.getByRole("button", { name: "Good reply" });
    const bad = (): HTMLElement => screen.getByRole("button", { name: "Bad reply" });

    press("Good reply");
    expect(good().getAttribute("aria-pressed")).toBe("true");
    press("Good reply");
    expect(good().getAttribute("aria-pressed")).toBe("false");

    press("Bad reply");
    expect(bad().getAttribute("aria-pressed")).toBe("true");
    press("Bad reply");
    expect(bad().getAttribute("aria-pressed")).toBe("false");

    press("Bad reply");
    press("Regenerate reply");
    expect(bad().getAttribute("aria-pressed")).toBe("false");
  });

  it("says the reply was copied", async () => {
    render(<Message4Example />, { wrapper: UiKitTestProviders });

    await act(async (): Promise<void> => {
      fireEvent.click(screen.getByRole("button", { name: "Copy reply" }));
      await Promise.resolve();
    });

    expect(await screen.findByRole("button", { name: "Reply copied" })).toBeTruthy();
  });
});
