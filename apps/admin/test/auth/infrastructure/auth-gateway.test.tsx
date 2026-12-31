import { AUTH_MESSAGES, AuthNotConnectedError } from "@repo/auth";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { startAuthGateway } from "../../../src/features/auth/infrastructure/auth-gateway";
import { address, resetBrowser, stubBrowser, visit } from "../app";

// The app's own composition root, not the fake that test/setup-auth.ts puts in its place.
vi.unmock("../../../src/features/auth/infrastructure/auth-gateway");
vi.mock("@tanstack/react-query-devtools", () => ({ ReactQueryDevtools: () => null }));

beforeEach(stubBrowser);
afterEach(resetBrowser);

const PASSWORD = "Long-enough-password-1";

/** Waits for the message that sign-in is not connected yet, in the alert a form shows. */
async function expectNotConnected(): Promise<void> {
  expect((await screen.findByRole("alert")).textContent).toContain(AUTH_MESSAGES.notConnected);
}

describe("the auth gateway the admin app is built with", () => {
  it("has nobody signed in and connects to no server", async () => {
    const gateway = startAuthGateway();

    await expect(gateway.getSession()).resolves.toBeNull();
    await expect(gateway.signIn({ email: "sam@example.com", password: PASSWORD })).rejects.toBeInstanceOf(AuthNotConnectedError);
  });
});

describe("the admin sign-in pages before sign-in is connected", () => {
  it("say so when someone signs in, and keep what was typed", async () => {
    visit("/auth/login");
    await userEvent.type(await screen.findByRole("textbox", { name: "Email" }), "sam@example.com");
    await userEvent.type(screen.getByLabelText("Password"), PASSWORD);
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

    await expectNotConnected();
    expect(screen.getByRole("textbox", { name: "Email" })).toHaveProperty("value", "sam@example.com");
    expect(address()).toBe("/auth/login");
  });

  it("say so when someone asks for a reset link", async () => {
    visit("/auth/forgot-password");
    await userEvent.type(await screen.findByRole("textbox", { name: "Email" }), "sam@example.com{Enter}");

    await expectNotConnected();
    expect(screen.getByRole("heading", { level: 1, name: "Forgot your password?" })).toBeDefined();
  });

  it("say so on an invitation's page, and offer to try again", async () => {
    visit("/auth/accept-invite?token=from-an-email");

    expect(await screen.findByRole("heading", { level: 1, name: "This invitation could not be opened" })).toBeDefined();
    expect(screen.getByText(AUTH_MESSAGES.notConnected)).toBeDefined();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { level: 1, name: "This invitation could not be opened" })).toBeDefined();
  });

  it("send someone to sign in from a page only admins may open, since nobody is signed in", async () => {
    visit("/account");

    expect(await screen.findByRole("heading", { level: 1, name: "Sign in to admin" })).toBeDefined();
    expect(address()).toBe("/auth/login?returnTo=%2Faccount");
  });
});
