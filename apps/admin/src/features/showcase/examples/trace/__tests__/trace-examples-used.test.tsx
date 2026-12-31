// @vitest-environment jsdom
// Trace examples run to the end the way a reader watches them: an apply that steps through every change and can be
// planned again (c-trace-5), a failed check turned into a pending request (c-trace-20), and DNS records copied while
// a check waits on them, then checked again (c-trace-21).
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { Trace5Example } from "@/features/showcase/examples/trace/trace-5";
import { Trace20Example } from "@/features/showcase/examples/trace/trace-20";
import { Trace21Example } from "@/features/showcase/examples/trace/trace-21";

import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

/** Longer than any of these demos' steps. */
const STEP_MS = 3_000;

async function passTime(ms: number): Promise<void> {
  await act(async (): Promise<void> => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

beforeEach((): void => {
  vi.useFakeTimers();
});

afterEach((): void => {
  cleanup();
  vi.useRealTimers();
});

describe("trace examples, run to the end", () => {
  installJsdomUiShims();

  it("applies every planned change in turn, then plans again", async () => {
    render(<Trace5Example />, { wrapper: UiKitTestProviders });

    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(screen.getByRole("status").textContent).toContain("Applied 0 of 3");
    for (let step = 0; step < 3; step += 1) {
      await passTime(STEP_MS);
    }
    expect(screen.getByRole("status").textContent).toContain("Apply complete");

    fireEvent.click(screen.getByRole("button", { name: "Plan again" }));
    await passTime(STEP_MS);
    expect(screen.getByRole("button", { name: "Apply" })).toBeTruthy();
  });

  it("turns the rejected proof of address into a pending request once screening finishes", async () => {
    render(<Trace20Example />, { wrapper: UiKitTestProviders });
    await passTime(STEP_MS);

    fireEvent.click(screen.getByRole("button", { name: "Request a new document" }));

    expect(screen.getByText("Waiting for a new proof of address")).toBeTruthy();
    expect(screen.getByText("Jordan was emailed a link to upload a recent one.")).toBeTruthy();
  });

  it("copies a record while the check waits, and checks again once it reports a partial result", async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<Trace21Example />, { wrapper: UiKitTestProviders });

    const [copy] = screen.getAllByRole("button", { name: /^Copy the /u });
    expect(copy).toBeDefined();
    fireEvent.click(copy ?? document.body);
    await passTime(0);
    expect(writeText).toHaveBeenCalledTimes(1);
    await passTime(STEP_MS);

    await passTime(STEP_MS);
    fireEvent.click(screen.getByRole("button", { name: "Check DNS again" }));
    await passTime(STEP_MS);
    expect(screen.getByText("Domain verified")).toBeTruthy();
  });
});
