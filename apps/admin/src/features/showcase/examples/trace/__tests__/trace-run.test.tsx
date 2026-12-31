// @vitest-environment jsdom
// The streaming agent run: its reasoning streams in, each tool step resolves in turn, and it can be stopped and run again.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { Trace2Example } from "@/features/showcase/examples/trace/trace-2";

import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

/** Longer than the whole run, in steps short enough that each timer is followed by the next. */
const RUN_MS = 8_000;
const TICK_MS = 24;

async function pass(ms: number): Promise<void> {
  for (let elapsed = 0; elapsed < ms; elapsed += TICK_MS) {
    await act(async (): Promise<void> => {
      await vi.advanceTimersByTimeAsync(TICK_MS);
    });
  }
}

beforeEach((): void => {
  vi.useFakeTimers();
});

afterEach((): void => {
  cleanup();
  vi.useRealTimers();
});

describe("the streaming run", () => {
  installJsdomUiShims();

  it("runs every step to the end, then starts again", async () => {
    render(<Trace2Example />, { wrapper: UiKitTestProviders });

    await pass(RUN_MS);
    expect(screen.getByRole("status").textContent).toBe("Finished in 4 steps");
    fireEvent.click(screen.getByRole("button", { name: /Thought for 4s/u }));
    expect(screen.getByText(/A 502 means/u)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Edited/u }));

    fireEvent.click(screen.getByRole("button", { name: "Run again" }));
    expect(screen.getByRole("status").textContent).toBe("Working");
  });

  it("stops where it is", async () => {
    render(<Trace2Example />, { wrapper: UiKitTestProviders });

    await pass(TICK_MS);
    fireEvent.click(screen.getByRole("button", { name: "Stop" }));

    expect(screen.getByRole("status").textContent).toBe("Stopped by you");
    expect(screen.getByText("Stopped while thinking")).toBeTruthy();
  });
});
