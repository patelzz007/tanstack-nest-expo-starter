import { AuthUnavailableError, type AuthGateway } from "@repo/auth";
import { createMemorySessionStore, createMockAuthGateway } from "@repo/auth/mock";
import { AuthGatewayProvider } from "@repo/auth/react";
import { act, renderHook } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { describe, expect, it, vi } from "vite-plus/test";

import { pageAfterSignIn, withReturnTo } from "../../src/features/auth/application/access";
import { type AuthNavigation, type SignOutHandle, useSignOut } from "../../src/features/auth/application/auth-commands";

/** A navigation port that records where it was sent. */
function recordingNavigation(): AuthNavigation & { readonly visited: string[] } {
  const visited: string[] = [];
  return {
    visited,
    refresh: vi.fn(async (): Promise<void> => {}),
    goTo: async (href: string): Promise<void> => {
      visited.push(href);
    },
  };
}

/** Renders `useSignOut` under a provider of `gateway`. */
function renderSignOut(gateway: AuthGateway, navigation: AuthNavigation): SignOutHandle {
  const wrapper = ({ children }: { children: ReactNode }): ReactElement => (
    <AuthGatewayProvider gateway={gateway}>{children}</AuthGatewayProvider>
  );
  return renderHook(() => useSignOut("/todos", navigation), { wrapper }).result.current;
}

describe("the page to return to", () => {
  it.each([
    ["a page of the app", "/todos?tab=trash", "/auth/login?returnTo=%2Ftodos%3Ftab%3Dtrash"],
    ["the home page, where everyone lands anyway", "/", "/auth/login"],
    ["another site", "https://evil.example", "/auth/login"],
    ["an address that starts with two slashes", "//evil.example", "/auth/login"],
    ["an auth page", "/auth/no-access", "/auth/login"],
    ["nothing", undefined, "/auth/login"],
  ])("is kept only when it is %s", (_kind, returnTo, href) => {
    expect(withReturnTo("/auth/login", returnTo)).toBe(href);
  });

  it("is the home page after sign-in unless a safe one was asked for", () => {
    expect(pageAfterSignIn("/todos")).toBe("/todos");
    expect(pageAfterSignIn("https://evil.example")).toBe("/");
    expect(pageAfterSignIn(undefined)).toBe("/");
  });
});

describe("signing out", () => {
  it("reads the session again, then goes to sign in with the page to return to", async () => {
    const navigation = recordingNavigation();
    const { signOut } = renderSignOut(createMockAuthGateway({ sessionStore: createMemorySessionStore("x") }), navigation);

    await act(signOut);

    expect(navigation.refresh).toHaveBeenCalledOnce();
    expect(navigation.visited).toEqual(["/auth/login?returnTo=%2Ftodos"]);
  });

  it("stays on the page and says why when the server cannot be reached", async () => {
    const gateway = createMockAuthGateway({ sessionStore: createMemorySessionStore() });
    const navigation = recordingNavigation();
    const hook = renderHook(() => useSignOut(undefined, navigation), {
      wrapper: ({ children }: { children: ReactNode }): ReactElement => (
        <AuthGatewayProvider
          gateway={{
            ...gateway,
            signOut: async (): Promise<void> => {
              throw new AuthUnavailableError();
            },
          }}
        >
          {children}
        </AuthGatewayProvider>
      ),
    });

    await act(hook.result.current.signOut);

    expect(hook.result.current.error).toBe("We could not reach the server. Check your connection and try again.");
    expect(hook.result.current.isPending).toBe(false);
    expect(navigation.visited).toEqual([]);
  });

  it("does nothing on a second press while the first is running", async () => {
    let finish = (): void => {};
    const gateway = createMockAuthGateway({ sessionStore: createMemorySessionStore() });
    const signOut = vi.fn(
      async (): Promise<void> =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    const navigation = recordingNavigation();
    const hook = renderHook(() => useSignOut(undefined, navigation), {
      wrapper: ({ children }: { children: ReactNode }): ReactElement => (
        <AuthGatewayProvider gateway={{ ...gateway, signOut }}>{children}</AuthGatewayProvider>
      ),
    });

    let first = Promise.resolve();
    act(() => {
      first = hook.result.current.signOut();
    });
    expect(hook.result.current.isPending).toBe(true);
    await act(hook.result.current.signOut);
    finish();
    await act(async () => first);

    expect(signOut).toHaveBeenCalledOnce();
    expect(navigation.visited).toEqual(["/auth/login"]);
  });
});
