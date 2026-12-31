/** @vitest-environment jsdom */
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";

import { deferred } from "../../../test/web/support";
import type { AuthStep } from "../../index";
import { type StepFeedback, useAuthCommand } from "../auth-command";

/** A feedback that records what it was asked to do. */
function recordingFeedback(): StepFeedback & { readonly calls: string[] } {
  const calls: string[] = [];
  return { calls, show: ({ message }) => calls.push(`show ${message}`), clear: () => calls.push("clear") };
}

describe("useAuthCommand", () => {
  it("knows what is under way until it answers, and hands a step that is not an error on", async () => {
    const feedback = recordingFeedback();
    const onNextStep = vi.fn<(step: AuthStep) => void>();
    const { result } = renderHook(() => useAuthCommand<"passkey">(feedback, onNextStep));
    const answer = deferred<AuthStep>();

    let running: Promise<void> = Promise.resolve();
    act(() => {
      running = result.current.run("passkey", () => answer.promise);
    });
    expect(result.current.pending).toBe("passkey");
    expect(feedback.calls).toEqual(["clear"]);

    await act(async () => {
      answer.resolve({ kind: "redirect", url: "https://example.com" });
      await running;
    });
    expect(result.current.pending).toBeNull();
    expect(onNextStep).toHaveBeenCalledWith({ kind: "redirect", url: "https://example.com" });
  });

  it("shows an error step on the form and does not hand it on", async () => {
    const feedback = recordingFeedback();
    const onNextStep = vi.fn<(step: AuthStep) => void>();
    const { result } = renderHook(() => useAuthCommand<"send">(feedback, onNextStep));

    await act(() => result.current.run("send", async () => ({ kind: "error", message: "Offline" })));

    expect(feedback.calls).toEqual(["clear", "show Offline"]);
    expect(onNextStep).not.toHaveBeenCalled();
  });

  it("leaves a second command alone while the first is under way", async () => {
    const { result } = renderHook(() => useAuthCommand<"a" | "b">(recordingFeedback(), vi.fn()));
    const answer = deferred<AuthStep>();
    const second = vi.fn<() => Promise<AuthStep>>();

    let first: Promise<void> = Promise.resolve();
    act(() => {
      first = result.current.run("a", () => answer.promise);
      void result.current.run("b", second);
    });

    expect(second).not.toHaveBeenCalled();
    expect(result.current.pending).toBe("a");
    await act(async () => {
      answer.resolve({ kind: "signIn", message: "Again" });
      await first;
    });
  });

  it("is free again after a command fails unexpectedly", async () => {
    const { result } = renderHook(() => useAuthCommand<() => void>(recordingFeedback(), vi.fn()));
    const marker = (): void => undefined;

    await act(async () => {
      await expect(result.current.run(marker, () => Promise.reject(new Error("bug")))).rejects.toThrow("bug");
    });

    expect(result.current.pending).toBeNull();
    const answer = deferred<AuthStep>();
    act(() => {
      void result.current.run(marker, () => answer.promise);
    });
    expect(result.current.pending).toBe(marker);
  });
});
