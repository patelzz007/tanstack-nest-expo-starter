import {
  DEMO_BACKUP_CODE,
  DEMO_EMAILS,
  DEMO_EXPIRED_TOKEN,
  DEMO_PASSWORD,
  DEMO_TWO_FACTOR_CODE,
  demoTokenFor,
} from "@repo/auth/mock";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { address, resetBrowser, stubBrowser, visit } from "./app";
import { signInBrowser } from "./sessions";

vi.mock("@tanstack/react-query-devtools", () => ({ ReactQueryDevtools: () => null }));

beforeEach(stubBrowser);
afterEach(resetBrowser);

/** Signs in on the sign-in page with `email` and the demo password. */
async function signInWith(email: string): Promise<void> {
  await userEvent.type(await screen.findByRole("textbox", { name: "Email" }), email);
  await userEvent.type(screen.getByLabelText("Password"), DEMO_PASSWORD);
  await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
}

describe("signing in to admin", () => {
  it("asks an admin for a second factor, then returns to the page they came for", async () => {
    visit("/todos?tab=todos");
    expect(await screen.findByRole("heading", { level: 1, name: "Sign in to admin" })).toBeDefined();
    await signInWith(DEMO_EMAILS.admin);

    expect(await screen.findByRole("heading", { level: 1, name: "Two-factor authentication" })).toBeDefined();
    expect(address()).toMatch(/^\/auth\/2fa\?challenge=mock\.[\w-]+&returnTo=%2Ftodos%3Ftab%3Dtodos$/u);
    expect(screen.getByText(DEMO_TWO_FACTOR_CODE)).toBeDefined();
    await userEvent.type(screen.getByRole("textbox", { name: "Authentication code" }), `${DEMO_TWO_FACTOR_CODE}{Enter}`);

    expect(await screen.findByText("Call Ann")).toBeDefined();
    expect(address()).toBe("/todos?tab=todos");
  });

  it("takes a backup code in place of the app's code", async () => {
    visit("/auth/login");
    await signInWith(DEMO_EMAILS.admin);
    await userEvent.click(await screen.findByRole("button", { name: "Use a backup code instead" }));

    expect(screen.getByText("Enter one of the backup codes you saved when you turned this on.")).toBeDefined();
    await userEvent.type(screen.getByLabelText("Backup code"), `${DEMO_BACKUP_CODE}{Enter}`);

    expect(await screen.findByText("API status: ok")).toBeDefined();
    expect(address()).toBe("/");
  });

  it("sends an account without the admin role on to the no-access page", async () => {
    visit("/auth/login?returnTo=%2Ftodos");
    await signInWith(DEMO_EMAILS.signsIn);

    expect(await screen.findByRole("heading", { level: 1, name: "This account has no admin access" })).toBeDefined();
    expect(address()).toBe("/auth/no-access?returnTo=%2Ftodos");
  });

  it("keeps what was typed and says so when the password is wrong", async () => {
    visit("/auth/login");
    await userEvent.type(await screen.findByRole("textbox", { name: "Email" }), DEMO_EMAILS.admin);
    await userEvent.type(screen.getByLabelText("Password"), "Not-the-right-password-1");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText("Email or password is incorrect.")).toBeDefined();
    expect(address()).toBe("/auth/login");
  });

  it("tells an unverified address so on the sign-in page, since admins verify none", async () => {
    visit("/auth/login");
    await signInWith(DEMO_EMAILS.unverified);

    expect(
      await screen.findByText(`Verify your email address to sign in. We sent a link to ${DEMO_EMAILS.unverified}.`),
    ).toBeDefined();
  });

  it.each(["Google", "Use a passkey"])("signs in with %s as the demo's ordinary account", async (button) => {
    visit("/auth/login");
    await userEvent.click(await screen.findByRole("button", { name: button }));

    expect(await screen.findByRole("heading", { level: 1, name: "This account has no admin access" })).toBeDefined();
  });

  it("lists the demo password and addresses while the mock stands in for the API", async () => {
    visit("/auth/login");

    expect(await screen.findByText(DEMO_PASSWORD)).toBeDefined();
    expect(screen.getByText("Signs in, but has no admin access")).toBeDefined();
  });

  it.each([
    ["/auth", "/auth/login"],
    ["/auth?returnTo=%2Ftodos", "/auth/login?returnTo=%2Ftodos"],
    ["/auth/2fa?returnTo=%2Ftodos", "/auth/login?returnTo=%2Ftodos"],
    ["/auth/magic-link", "/auth/login"],
  ])("sends %s on to sign in", async (path, target) => {
    visit(path);

    await waitFor(() => expect(address()).toBe(target));
  });

  it("sends an admin who is signed in already on to the page they came for", async () => {
    await signInBrowser("admin");
    visit("/auth/login?returnTo=%2Ftodos%3Ftab%3Dtodos");

    expect(await screen.findByText("Call Ann")).toBeDefined();
    expect(address()).toBe("/todos?tab=todos");
  });

  it("lets someone signed in without the admin role sign in with another account", async () => {
    await signInBrowser("user");
    visit("/auth/login");

    expect(await screen.findByRole("heading", { level: 1, name: "Sign in to admin" })).toBeDefined();
  });
});

describe("a forgotten password", () => {
  it("sends a reset link, can send it again, and shows where the demo's email would have led", async () => {
    visit("/auth/login?returnTo=%2Ftodos");
    await userEvent.click(await screen.findByRole("link", { name: "Forgot password?" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Forgot your password?" })).toBeDefined();
    await userEvent.type(screen.getByRole("textbox", { name: "Email" }), `${DEMO_EMAILS.admin}{Enter}`);

    expect(await screen.findByRole("heading", { level: 1, name: "Check your email" })).toBeDefined();
    expect(
      screen.getByText(`If an account exists for ${DEMO_EMAILS.admin}, we sent a link to reset its password.`),
    ).toBeDefined();
    expect(address()).toBe("/auth/forgot-password?email=admin%40example.com&returnTo=%2Ftodos");
    expect(screen.getByRole("link", { name: "Open the link" }).getAttribute("href")).toMatch(
      /^\/auth\/reset-password\?token=mock\.[\w-]+$/u,
    );
    await userEvent.click(screen.getByRole("button", { name: "Send it again" }));

    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("we sent a link to reset its password"));
    await userEvent.click(screen.getByRole("link", { name: "Back to sign in" }));
    await waitFor(() => expect(address()).toBe("/auth/login?returnTo=%2Ftodos"));
  });

  it("sets a new password from the link, then asks to sign in with it", async () => {
    const token = demoTokenFor("resetPassword", DEMO_EMAILS.admin, Date.now());
    visit(`/auth/reset-password?token=${token}`);
    expect(await screen.findByRole("heading", { level: 1, name: "Choose a new password" })).toBeDefined();
    await userEvent.type(screen.getByLabelText("New password"), "Correct-horse-battery-8x");
    await userEvent.type(screen.getByLabelText("Confirm new password"), "Correct-horse-battery-8x{Enter}");

    expect(await screen.findByText("Your password is changed. Sign in with the new one.")).toBeDefined();
    expect(address()).toBe("/auth/login");
  });

  it("offers a new link when the reset link has expired", async () => {
    visit(`/auth/reset-password?token=${DEMO_EXPIRED_TOKEN}`);
    await userEvent.type(await screen.findByLabelText("New password"), "Correct-horse-battery-8x");
    await userEvent.type(screen.getByLabelText("Confirm new password"), "Correct-horse-battery-8x{Enter}");

    expect(await screen.findByRole("heading", { level: 1, name: "This link has expired" })).toBeDefined();
    await userEvent.click(screen.getByRole("button", { name: "Send a new link" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Forgot your password?" })).toBeDefined();
  });

  it("treats a reset page without a token as an expired link", async () => {
    visit("/auth/reset-password");

    expect(await screen.findByRole("heading", { level: 1, name: "This link has expired" })).toBeDefined();
  });
});

describe("signing in with a link", () => {
  it("emails a link, and tells the person to check the inbox", async () => {
    visit("/auth/login");
    await userEvent.type(await screen.findByRole("textbox", { name: "Email" }), DEMO_EMAILS.admin);
    await userEvent.click(screen.getByRole("button", { name: "Email me a link" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Check your email" })).toBeDefined();
    expect(address()).toBe("/auth/magic-link?email=admin%40example.com");
    expect(screen.getByRole("link", { name: "Open the link" }).getAttribute("href")).toMatch(
      /^\/auth\/magic-link\?token=mock\.[\w-]+$/u,
    );
    await userEvent.click(screen.getByRole("button", { name: "Send it again" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("we sent a link to sign in"));
  });

  it("opens the link, and still asks an admin for the second factor", async () => {
    visit(`/auth/magic-link?token=${demoTokenFor("magicLink", DEMO_EMAILS.admin, Date.now())}&returnTo=%2Ftodos`);

    expect(await screen.findByRole("heading", { level: 1, name: "Two-factor authentication" })).toBeDefined();
    expect(address()).toMatch(/^\/auth\/2fa\?challenge=[^&]+&returnTo=%2Ftodos$/u);
  });

  it("says when the link has expired, and offers another way in", async () => {
    visit(`/auth/magic-link?token=${DEMO_EXPIRED_TOKEN}`);

    expect(await screen.findByRole("heading", { level: 1, name: "This link has expired" })).toBeDefined();
    await userEvent.click(screen.getByRole("button", { name: "Sign in another way" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Sign in to admin" })).toBeDefined();
  });
});
