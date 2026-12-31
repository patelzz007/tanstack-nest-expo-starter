// The auth screens when the server cannot be reached for a command the fake's accounts cannot make fail by themselves:
// the gateway's command throws `AuthUnavailableError`, as the live adapter will when the phone is offline. Each screen
// keeps what was typed, says so, and can try again.

import { AUTH_MESSAGES, AuthUnavailableError } from "@repo/auth";
import { testTokenFor } from "@repo/auth/testing";
import { screen } from "@testing-library/react-native";

import type * as Infrastructure from "../../src/features/auth/infrastructure/auth-runtime";
import { landsOn, openAt, press, STRONG_PASSWORD, type } from "./auth-screens";
import type * as FakeGateway from "./fake-gateway";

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
      const { fakeAuthGateway } = jest.requireActual<typeof FakeGateway>("./fake-gateway");
      const runtime = actual.createAuthRuntime({ ...options, gateway: fakeAuthGateway() });
      const { gateway } = runtime;
      return {
        ...runtime,
        gateway: {
          ...gateway,
          resetPassword: async (...args: Parameters<typeof gateway.resetPassword>) =>
            mockFailing.has("resetPassword") ? mockUnreachable() : gateway.resetPassword(...args),
          verifyEmail: async (token: string) => (mockFailing.has("verifyEmail") ? mockUnreachable() : gateway.verifyEmail(token)),
        },
      };
    },
  };
});

afterEach(() => mockFailing.clear());

describe("when the server cannot be reached", () => {
  it("an emailed link says so, and works when tried again", async () => {
    mockFailing.add("verifyEmail");
    const token = testTokenFor("verifyEmail", "new@example.com", Date.now());
    const app = await openAt(`/auth/verify-email?token=${encodeURIComponent(token)}&returnTo=%2Ftodos`);

    expect(await screen.findByRole("alert")).toHaveTextContent(AUTH_MESSAGES.unavailable);
    mockFailing.clear();
    await press("Try again");

    await landsOn(app, "/todos");
  });

  it("the new password stays typed, with the reason above the button", async () => {
    mockFailing.add("resetPassword");
    const token = testTokenFor("resetPassword", "alex@example.com", Date.now());
    await openAt(`/auth/reset-password?token=${encodeURIComponent(token)}`);

    await type("New password", STRONG_PASSWORD);
    await type("Confirm new password", STRONG_PASSWORD);
    await press("Save password");

    expect(await screen.findByRole("alert")).toHaveTextContent(AUTH_MESSAGES.unavailable);
    expect(screen.getByLabelText("New password")).toHaveDisplayValue(STRONG_PASSWORD);
  });
});
