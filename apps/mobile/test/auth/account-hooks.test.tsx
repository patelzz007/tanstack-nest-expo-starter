import type { Passkey } from "@repo/contracts";
import { act, render, renderHook, screen } from "@testing-library/react-native";
import { Component, type ReactElement, type ReactNode } from "react";
import { Text } from "react-native";

import { usePasskeys } from "../../src/features/auth/application/auth-queries";
import type { AuthRuntime } from "../../src/features/auth/application/auth-runtime";
import { AuthRuntimeProvider } from "../../src/features/auth/application/auth-runtime-provider";
import { useSignedInSession } from "../../src/features/auth/components/signed-in-session";
import { instantRuntime, renderAuthHook } from "./auth-harness";

/** A runtime whose `listPasskeys` answers with `list`. */
function runtimeListing(list: () => Promise<Passkey[]>): AuthRuntime {
  const runtime = instantRuntime();
  return { ...runtime, gateway: { ...runtime.gateway, listPasskeys: list } };
}

/** Shows the error a child threw while rendering. */
class Boundary extends Component<{ readonly children: ReactNode }, { readonly message: string | null }> {
  public override state = { message: null };

  /** Keeps the message of what was thrown. */
  public static getDerivedStateFromError(error: Error): { readonly message: string } {
    return { message: error.message };
  }

  /** The error's message, or the children. */
  public override render(): ReactNode {
    return this.state.message === null ? this.props.children : <Text>{this.state.message}</Text>;
  }
}

/** Reads the passkeys, to put under a boundary. */
function PasskeyCount(): ReactElement {
  const { snapshot } = usePasskeys();
  return <Text>{snapshot.status}</Text>;
}

describe("the passkeys query", () => {
  it("lets a late answer go once the screen has closed", async () => {
    let answer: (passkeys: Passkey[]) => void = (): void => undefined;
    const pending = new Promise<Passkey[]>((resolve): void => {
      answer = resolve;
    });
    const { result, unmount } = await renderHook(usePasskeys, {
      wrapper: ({ children }: { readonly children: ReactNode }): ReactElement => (
        <AuthRuntimeProvider runtime={runtimeListing(async (): Promise<Passkey[]> => pending)}>{children}</AuthRuntimeProvider>
      ),
    });

    await unmount();
    await act(async (): Promise<void> => answer([]));

    expect(result.current.snapshot).toEqual({ status: "loading" });
  });

  it("hands a bug to the screen's error boundary instead of hiding it", async () => {
    jest.spyOn(console, "error").mockImplementation((): void => undefined);
    const runtime = runtimeListing(async (): Promise<Passkey[]> => Promise.reject(new Error("The list is broken")));

    await render(
      <AuthRuntimeProvider runtime={runtime}>
        <Boundary>
          <PasskeyCount />
        </Boundary>
      </AuthRuntimeProvider>,
    );

    expect(await screen.findByText("The list is broken")).toBeOnTheScreen();
  });

  it("reads the list of the signed-in account", async () => {
    const { result } = await renderAuthHook(usePasskeys);

    // Nobody is signed in on a new phone.
    await act(async (): Promise<void> => undefined);
    expect(result.current.snapshot).toEqual({ status: "failed", message: "Your session has ended. Sign in again." });
  });
});

describe("the signed-in session", () => {
  it("is only there under the account guard", async () => {
    await expect(renderHook(useSignedInSession)).rejects.toThrow("account guard");
  });
});
