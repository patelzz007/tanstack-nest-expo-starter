import type { Session } from "@repo/contracts";

import type { AccountResult } from "../../src/application/account";
import { AUTH_MESSAGES } from "../../src/application/messages";

// What the account forms' tests share: a signed-in person, and a command whose answer the test decides when to give,
// so that the pending state can be seen before it settles.

/** Alex, signed in, with the changes a test asks for. */
export function sessionFor(user: Partial<Session["user"]> = {}): Session {
  return {
    user: {
      id: "user-alex",
      name: "Alex Morgan",
      email: "alex@example.com",
      role: "user",
      emailVerified: true,
      twoFactorEnabled: false,
      ...user,
    },
    expiresAt: Date.UTC(2027, 0, 31),
  };
}

/** A result that worked, with its message. */
export function done<TValue>(value: TValue, message: string): AccountResult<TValue> {
  return { kind: "done", value, message };
}

/** The result of a command after the session ended. */
export function signedOut<TValue>(): AccountResult<TValue> {
  return { kind: "signedOut", message: AUTH_MESSAGES.signedOut };
}

/** The result of a command when the server could not be reached. */
export function unavailable<TValue>(): AccountResult<TValue> {
  return { kind: "error", message: AUTH_MESSAGES.unavailable };
}

/** A promise and the function that settles it, for a command that answers when the test says. */
export interface Pending<TValue> {
  readonly promise: Promise<TValue>;
  readonly resolve: (value: TValue) => void;
}

/** A promise that the test settles itself. */
export function pending<TValue>(): Pending<TValue> {
  let settle: (value: TValue) => void = (): void => undefined;
  const promise = new Promise<TValue>((resolve: (value: TValue) => void): void => {
    settle = resolve;
  });
  return { promise, resolve: (value: TValue): void => settle(value) };
}
