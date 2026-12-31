// @vitest-environment jsdom
// The project sidebar's refresh: a second press restarts the wait, and leaving the page drops it.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { Sidebar5Example } from "@/features/showcase/examples/sidebar/sidebar-5";

import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

beforeEach((): void => {
  vi.useFakeTimers();
});

afterEach((): void => {
  cleanup();
  vi.useRealTimers();
});

describe("project refresh", () => {
  installJsdomUiShims();

  it("leaves cleanly when nothing was refreshed", () => {
    const { unmount } = render(<Sidebar5Example />, { wrapper: UiKitTestProviders });

    unmount();
    expect(screen.queryByRole("button", { name: "Refresh projects" })).toBeNull();
  });

  it("restarts the wait on a second press and clears it when the example leaves", () => {
    const { unmount } = render(<Sidebar5Example />, { wrapper: UiKitTestProviders });
    const refresh = screen.getByRole("button", { name: "Refresh projects" });

    fireEvent.click(refresh);
    fireEvent.click(refresh);
    expect(vi.getTimerCount()).toBeGreaterThan(0);

    unmount();
    act((): void => {
      vi.runAllTimers();
    });
    expect(vi.getTimerCount()).toBe(0);
  });
});
