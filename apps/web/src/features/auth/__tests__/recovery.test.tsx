import { testTokenFor, TEST_EMAILS, TEST_EXPIRED_TOKEN, TEST_PASSWORD } from "@repo/auth/testing";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { here, startBrowser, stopBrowser, visit } from "../../../../test/auth/app";
import { signInBrowser } from "../../../../test/auth/session";

vi.mock("@tanstack/react-query-devtools", () => ({ ReactQueryDevtools: () => null }));

beforeEach(startBrowser);
afterEach(stopBrowser);

const NEW_PASSWORD = "Another-horse-battery-8";
/** Long enough for the fake's latency in the browser. */
const SLOW = { timeout: 3000 };

/** A link of the fake's emails, as the fake would put in one. */
function linkToken(purpose: "verifyEmail" | "resetPassword" | "magicLink", email: string): string {
  return encodeURIComponent(testTokenFor(purpose, email, Date.now()));
}

describe("forgetting the password", () => {
  it("is reached from signing in, still on the way to the page the visitor came for", async () => {
    visit("/auth/login?returnTo=%2Ftodos");

    fireEvent.click(await screen.findByRole("link", { name: "Forgot password?" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Forgot your password?" })).toBeDefined();
    expect(here()).toBe("/auth/forgot-password?returnTo=%2Ftodos");
  });

  it("says a link is on its way, whatever the address, and can send it again", async () => {
    visit("/auth/forgot-password");
    fireEvent.change(await screen.findByRole("textbox", { name: "Email" }), { target: { value: "nobody@example.com" } });

    fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));

    const heading = await screen.findByRole("heading", { level: 1, name: "Check your email" }, SLOW);
    expect(document.activeElement).toBe(heading);
    expect(screen.getByText("If an account exists for nobody@example.com, we sent a link to reset its password.")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Send it again" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("nobody@example.com"), SLOW);
  });
});

describe("resetting the password", () => {
  it("leads to signing in with the new password, which the sign-in page says", async () => {
    visit(`/auth/reset-password?token=${linkToken("resetPassword", TEST_EMAILS.signsIn)}&returnTo=%2Ftodos`);
    expect(await screen.findByRole("heading", { level: 1, name: "Choose a new password" })).toBeDefined();

    fireEvent.change(screen.getByLabelText("New password"), { target: { value: NEW_PASSWORD } });
    fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: NEW_PASSWORD } });
    fireEvent.click(screen.getByRole("button", { name: "Save password" }));

    expect(await screen.findByText("Your password is changed. Sign in with the new one.", {}, SLOW)).toBeDefined();
    expect(here()).toBe("/auth/login?returnTo=%2Ftodos");
  });

  it("offers a new link when this one has expired", async () => {
    visit(`/auth/reset-password?token=${TEST_EXPIRED_TOKEN}`);
    fireEvent.change(await screen.findByLabelText("New password"), { target: { value: NEW_PASSWORD } });
    fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: NEW_PASSWORD } });

    fireEvent.click(screen.getByRole("button", { name: "Save password" }));

    expect(await screen.findByRole("heading", { level: 1, name: "This link no longer works" }, SLOW)).toBeDefined();
    fireEvent.click(screen.getByRole("link", { name: "Send a new reset link" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Forgot your password?" })).toBeDefined();
  });

  it("says a link without its token is not complete", async () => {
    visit("/auth/reset-password");

    expect(await screen.findByRole("heading", { level: 1, name: "This link no longer works" })).toBeDefined();
    expect(screen.getByText(/This link is not complete/u)).toBeDefined();
  });

  it("works for someone signed in too", async () => {
    await signInBrowser();
    visit(`/auth/reset-password?token=${linkToken("resetPassword", TEST_EMAILS.signsIn)}`);

    expect(await screen.findByRole("heading", { level: 1, name: "Choose a new password" })).toBeDefined();
  });
});

describe("verifying the email address", () => {
  it("says the link is on its way after signing in unverified, in the words of the step", async () => {
    visit("/auth/login");
    fireEvent.change(await screen.findByRole("textbox", { name: "Email" }), { target: { value: TEST_EMAILS.unverified } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: TEST_PASSWORD } });

    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Check your email" }, SLOW)).toBeDefined();
    expect(screen.getByText(`Verify your email address to sign in. We sent a link to ${TEST_EMAILS.unverified}.`)).toBeDefined();
  });

  it("says so in its own words after a reload, and sends the link again", async () => {
    visit("/auth/verify-email?email=sam%40example.com");

    expect(await screen.findByText("We sent a verification link to sam@example.com. Open it to continue.")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Send it again" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("sam@example.com"), SLOW);
  });

  it("opens the link, which signs in and returns to the page the visitor came for", async () => {
    visit(`/auth/verify-email?token=${linkToken("verifyEmail", "sam@example.com")}&returnTo=%2Ftodos`);

    expect(await screen.findByRole("heading", { level: 1, name: "Verifying your email" })).toBeDefined();
    expect(await screen.findByRole("heading", { level: 1, name: "Todos" }, SLOW)).toBeDefined();
  });

  it("says when the link has expired, and how to get a new one", async () => {
    visit(`/auth/verify-email?token=${TEST_EXPIRED_TOKEN}`);

    expect(await screen.findByRole("heading", { level: 1, name: "This link no longer works" }, SLOW)).toBeDefined();
    expect(screen.getByText(/Sign in to get a new one\.$/u)).toBeDefined();
  });

  it("explains itself without an address", async () => {
    visit("/auth/verify-email");

    expect(await screen.findByText("Open the link we emailed you to verify your address.")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Send it again" })).toBeNull();
  });
});

describe("signing in with a link", () => {
  it("says the link is on its way, whatever the address, and sends it again", async () => {
    visit("/auth/magic-link?email=nobody%40example.com");

    expect(await screen.findByText("If an account exists for nobody@example.com, we sent a link to sign in.")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Send it again" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("nobody@example.com"), SLOW);
  });

  it("opens the link, which signs in", async () => {
    visit(`/auth/magic-link?token=${linkToken("magicLink", TEST_EMAILS.signsIn)}&returnTo=%2Ftodos`);

    expect(await screen.findByRole("heading", { level: 1, name: "Todos" }, SLOW)).toBeDefined();
  });

  it("says when the link has expired", async () => {
    visit(`/auth/magic-link?token=${TEST_EXPIRED_TOKEN}`);

    expect(await screen.findByText(/Sign in to have a new one sent\.$/u, {}, SLOW)).toBeDefined();
  });

  it("explains itself without an address", async () => {
    visit("/auth/magic-link");

    expect(await screen.findByText("Open the link we emailed you to sign in.")).toBeDefined();
  });
});
