// The auth screens when the server cannot be reached for a command the demo accounts cannot make fail by themselves:
// the gateway's command throws `AuthUnavailableError`, as the live adapter will when the phone is offline. Each screen
// keeps what was typed, says so, and can try again.

import { AUTH_MESSAGES, AuthUnavailableError } from "@repo/auth";
import { demoTokenFor } from "@repo/auth/mock";
import { screen } from "@testing-library/react-native";

import type * as Infrastructure from "../../src/features/auth/infrastructure/auth-runtime";
import { AUTH_STAND_INS, openAt, press, STRONG_PASSWORD, type } from "./auth-screens";

/** The commands that fail in this file. `mock…` so that the hoisted factory below may use it. */
const mockFailing = new Set<string>();

/** A command that cannot reach the server. */
async function mockUnreachable<TResult>(): Promise<TResult> {
  throw new AuthUnavailableError();
}

jest.mock("../../src/features/auth/infrastructure/auth-runtime", () => {
  const actual = jest.requireActual<typeof Infrastructure>("../../src/features/auth/infrastructure/auth-runtime");
  return {
    ...actual,
    createAuthRuntime: (options?: Infrastructure.AuthRuntimeOptions) => {
      const runtime = actual.createAuthRuntime(options);
      const { gateway } = runtime;
      return {
        ...runtime,
        gateway: {
          ...gateway,
          resetPassword: mockFailing.has("resetPassword") ? mockUnreachable : gateway.resetPassword,
        },
      };
    },
  };
});

afterEach(() => mockFailing.clear());

describe("when the server cannot be reached", () => {
  it("the new password stays typed, with the reason above the button", async () => {
    mockFailing.add("resetPassword");
    const token = demoTokenFor("resetPassword", "alex@example.com", Date.now());
    await openAt(`/auth/reset-password?token=${encodeURIComponent(token)}`, AUTH_STAND_INS);

    await type("New password", STRONG_PASSWORD);
    await type("Confirm new password", STRONG_PASSWORD);
    await press("Save password");

    expect(await screen.findByRole("alert")).toHaveTextContent(AUTH_MESSAGES.unavailable);
    expect(screen.getByLabelText("New password")).toHaveDisplayValue(STRONG_PASSWORD);
  });
});
