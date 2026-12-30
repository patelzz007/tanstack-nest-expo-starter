import type { Session } from "@repo/contracts";
import { describe, expect, it, vi } from "vite-plus/test";

import { createSessionState } from "../src/index";

const session: Session = {
  user: {
    id: "user-alex",
    name: "Alex Morgan",
    email: "alex@example.com",
    role: "user",
    emailVerified: true,
    twoFactorEnabled: false,
  },
  expiresAt: 1_800_000_000_000,
};

/** A reader whose answers the test releases one at a time, to make reads overlap. */
function deferredReader(): {
  reader: { getSession: () => Promise<Session | null> };
  answer: (value: Session | null) => void;
} {
  const pending: Array<(value: Session | null) => void> = [];
  return {
    reader: { getSession: (): Promise<Session | null> => new Promise((resolve) => pending.push(resolve)) },
    answer: (value: Session | null): void => {
      pending.shift()?.(value);
    },
  };
}

describe("createSessionState", () => {
  it("is loading, and reads nothing, until it is first refreshed", () => {
    const getSession = vi.fn(async (): Promise<Session | null> => null);
    const state = createSessionState({ getSession });

    expect(state.getSnapshot()).toEqual({ status: "loading" });
    expect(getSession).not.toHaveBeenCalled();
  });

  it("is signed in or out as the reader says, and tells its listeners", async () => {
    let current: Session | null = session;
    const state = createSessionState({ getSession: async (): Promise<Session | null> => current });
    const listener = vi.fn();
    state.subscribe(listener);

    expect(await state.refresh()).toEqual({ status: "signedIn", session });
    current = null;
    expect(await state.refresh()).toEqual({ status: "signedOut" });
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("keeps the same snapshot, and stays quiet, when a refresh finds nothing new", async () => {
    const state = createSessionState({ getSession: async (): Promise<Session | null> => ({ ...session }) });
    const listener = vi.fn();
    state.subscribe(listener);

    const first = await state.refresh();
    const second = await state.refresh();

    expect(second).toBe(first);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("tells a session that changed apart from the one before", async () => {
    let current: Session = session;
    const state = createSessionState({ getSession: async (): Promise<Session | null> => current });
    await state.refresh();

    current = { ...session, user: { ...session.user, twoFactorEnabled: true } };
    expect(await state.refresh()).toEqual({ status: "signedIn", session: current });
  });

  it("stops calling a listener once it unsubscribes", async () => {
    const state = createSessionState({ getSession: async (): Promise<Session | null> => session });
    const listener = vi.fn();
    const unsubscribe = state.subscribe(listener);

    unsubscribe();
    await state.refresh();

    expect(listener).not.toHaveBeenCalled();
  });

  it("lets the last refresh started win when reads overlap", async () => {
    const { reader, answer } = deferredReader();
    const state = createSessionState(reader);

    const early = state.refresh();
    const late = state.refresh();
    answer(session);
    answer(null);

    expect(await late).toEqual({ status: "signedOut" });
    expect(await early).toEqual({ status: "signedOut" });
    expect(state.getSnapshot()).toEqual({ status: "signedOut" });
  });

  it("keeps the old snapshot when the reader fails", async () => {
    const failure = new Error("offline");
    const state = createSessionState({
      getSession: async (): Promise<Session | null> => {
        throw failure;
      },
    });

    await expect(state.refresh()).rejects.toBe(failure);
    expect(state.getSnapshot()).toEqual({ status: "loading" });
  });
});
