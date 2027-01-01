// @vitest-environment jsdom
// The animated-icons recipe for a reader who asks for reduced motion. Its own file: Motion reads the preference once,
// the first time any icon asks, so every render in this file sees the reduced-motion answer.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vite-plus/test";

import { DataTableRecipeAnimatedIcons } from "@/features/showcase/examples/data-table/data-table-recipe-animated-icons";

import { installJsdomUiShims, installReducedMotion } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

let consoleError: MockInstance<typeof console.error>;

beforeEach((): void => {
  consoleError = vi.spyOn(console, "error").mockImplementation((): void => undefined);
});

afterEach((): void => {
  cleanup();
  expect(consoleError).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

describe("animated icons recipe with reduced motion", () => {
  installJsdomUiShims();
  // Reduced motion alone: every-query-matches would also switch the table to its phone cards.
  installReducedMotion();

  it("keeps every icon still: no motion is bound to its menu item", async () => {
    render(<DataTableRecipeAnimatedIcons />, { wrapper: UiKitTestProviders });
    // `addEventListener` lives on EventTarget: a spy on HTMLElement's prototype would see nothing. Spied only now, so
    // it sees the icons the row menu mounts and nothing the table bound before.
    const listen = vi.spyOn(EventTarget.prototype, "addEventListener");

    // The icons live in the row menu: opening it mounts them.
    fireEvent.click(screen.getByRole("button", { name: "Actions for Team chat" }));
    expect(await screen.findByRole("menuitem", { name: "Sync" })).toBeTruthy();

    expect(listen.mock.calls.some(([type]) => type === "pointerenter")).toBe(false);
  });
});
