// Signing out can fail when the server cannot be reached. This file wraps the tests' fake gateway so that signing out
// throws, since the fake never fails to.
import { AUTH_MESSAGES, type AuthGateway, AuthUnavailableError } from "@repo/auth";
import { fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { address, resetBrowser, stubBrowser, visit } from "./app";
import { signInBrowser } from "./sessions";

vi.mock("@tanstack/react-query-devtools", () => ({ ReactQueryDevtools: () => null }));
vi.mock("../../src/features/auth/infrastructure/auth-gateway", async () => {
  const { startFakeAuthGateway } = await import("./fake-gateway");
  return {
    startAuthGateway: (): AuthGateway => ({
      ...startFakeAuthGateway(),
      signOut: async (): Promise<void> => {
        throw new AuthUnavailableError();
      },
    }),
  };
});

beforeEach(stubBrowser);
afterEach(resetBrowser);

describe("signing out of the account pages", () => {
  it("keeps the admin signed in when it fails, and says why", async () => {
    await signInBrowser("admin");
    visit("/account");

    fireEvent.click(await screen.findByRole("button", { name: "Sign out" }));

    expect((await screen.findByRole("alert")).textContent).toBe(AUTH_MESSAGES.unavailable);
    expect(address()).toBe("/account");
  });
});
