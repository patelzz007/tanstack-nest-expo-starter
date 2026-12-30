// What the web sign-in forms' tests share: the mock gateway behind the real application functions (so the messages are
// the ones people read), and a promise a test settles by hand (so it can look at a form while a command is under way).
import type { AuthGateway } from "../../src/index";
import { createMemorySessionStore, createMockAuthGateway } from "../../src/mock/index";

/** The mock gateway with no latency and an empty session, as the forms' actions see it. */
export function mockGateway(): AuthGateway {
  return createMockAuthGateway({ sessionStore: createMemorySessionStore(), latencyMs: 0 });
}

/** A promise and the function that settles it. */
export interface Deferred<T> {
  readonly promise: Promise<T>;
  readonly resolve: (value: T) => void;
}

/** A promise the test resolves when it is ready to. */
export function deferred<T>(): Deferred<T> {
  let resolve: (value: T) => void = (): void => undefined;
  const promise = new Promise<T>((settle: (value: T) => void): void => {
    resolve = settle;
  });
  return { promise, resolve };
}
