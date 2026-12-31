// The auth feature's hooks, rendered under the provider the app's root puts around them, with the phone's own runtime
// over the fake keychain, with the tests' fake gateway behind it. Commands answer at once.

import { renderHook } from "@testing-library/react-native";
import type { ReactElement, ReactNode } from "react";

import type { AuthRuntime } from "../../src/features/auth/application/auth-runtime";
import { AuthRuntimeProvider } from "../../src/features/auth/application/auth-runtime-provider";
import { createAuthRuntime } from "../../src/features/auth/infrastructure/auth-runtime";
import { fakeAuthGateway } from "./fake-gateway";

/** A rendered hook, and the runtime it runs on. */
export interface RenderedAuthHook<TResult> {
  readonly result: { readonly current: TResult };
  /** Renders the hook again, as a screen does when something else changes. */
  readonly rerender: () => Promise<void>;
  /** Takes the hook away, as leaving the screen does. */
  readonly unmount: () => Promise<void>;
  readonly runtime: AuthRuntime;
}

/** A runtime whose commands answer at once. */
export function instantRuntime(): AuthRuntime {
  return createAuthRuntime({ gateway: fakeAuthGateway() });
}

/** Renders `hook` inside an `AuthRuntimeProvider` for `runtime`. */
export async function renderAuthHook<TResult>(
  hook: () => TResult,
  runtime: AuthRuntime = instantRuntime(),
): Promise<RenderedAuthHook<TResult>> {
  const wrapper = ({ children }: { readonly children: ReactNode }): ReactElement => (
    <AuthRuntimeProvider runtime={runtime}>{children}</AuthRuntimeProvider>
  );
  const { result, rerender, unmount } = await renderHook<TResult, undefined>(hook, { wrapper });
  return { result, rerender: async (): Promise<void> => rerender(undefined), unmount, runtime };
}
