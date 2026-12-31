import { AUTH_MESSAGES, AuthNotConnectedError } from "@repo/auth";
import { fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { readSession } from "../../../src/features/auth/application/auth-queries";
import { startAuthGateway } from "../../../src/features/auth/infrastructure/auth-gateway";
import { here, startBrowser, stopBrowser, visit } from "../app";

// The app's own composition root, not the fake that test/setup.ts puts in its place.
vi.unmock("../../../src/features/auth/infrastructure/auth-gateway");
vi.mock("@tanstack/react-query-devtools", () => ({ ReactQueryDevtools: () => null }));

beforeEach(startBrowser);
afterEach(stopBrowser);

const PASSWORD = "Long-enough-password-1";

/** Waits for the message that sign-in is not connected yet, in the alert a form shows. */
async function expectNotConnected(): Promise<void> {
  expect((await screen.findByRole("alert")).textContent).toContain(AUTH_MESSAGES.notConnected);
}

describe("the auth gateway the app is built with", () => {
  it("has nobody signed in and connects to no server", async () => {
    const gateway = startAuthGateway();

    await expect(readSession(gateway)).resolves.toBeNull();
    await expect(gateway.signIn({ email: "sam@example.com", password: PASSWORD })).rejects.toBeInstanceOf(AuthNotConnectedError);
  });
});

describe("the auth pages before sign-in is connected", () => {
  it("say so when someone signs in, and keep what was typed", async () => {
    visit("/auth/login");
    fireEvent.change(await screen.findByRole("textbox", { name: "Email" }), { target: { value: "sam@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: PASSWORD } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    await expectNotConnected();
    expect(screen.getByRole("textbox", { name: "Email" })).toHaveProperty("value", "sam@example.com");
    expect(here()).toBe("/auth/login");
  });

  it("say so when someone creates an account", async () => {
    visit("/auth/register");
    fireEvent.change(await screen.findByLabelText("Full name"), { target: { value: "Sam Lee" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "sam@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: PASSWORD } });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    await expectNotConnected();
  });

  it("say so when someone asks for a reset link", async () => {
    visit("/auth/forgot-password");
    fireEvent.change(await screen.findByRole("textbox", { name: "Email" }), { target: { value: "sam@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));

    await expectNotConnected();
    expect(screen.getByRole("heading", { level: 1, name: "Forgot your password?" })).toBeDefined();
  });

  it("say so when an emailed link is opened", async () => {
    visit("/auth/magic-link?token=from-an-email");

    await expectNotConnected();
  });

  it("send someone to sign in from a page that needs an account, since nobody is signed in", async () => {
    visit("/account");

    expect(await screen.findByRole("heading", { level: 1, name: "Sign in" })).toBeDefined();
    expect(here()).toBe("/auth/login?returnTo=%2Faccount");
  });
});
