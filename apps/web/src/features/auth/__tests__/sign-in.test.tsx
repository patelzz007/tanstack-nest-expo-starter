import { TEST_EMAILS, TEST_PASSWORD } from "@repo/auth/testing";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { here, startBrowser, stopBrowser, visit } from "../../../../test/auth/app";

vi.mock("@tanstack/react-query-devtools", () => ({ ReactQueryDevtools: () => null }));

beforeEach(startBrowser);
afterEach(stopBrowser);

/** Fills the sign-in form and sends it. */
async function signInWith(email: string, password: string): Promise<void> {
  fireEvent.change(await screen.findByRole("textbox", { name: "Email" }), { target: { value: email } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: password } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
}

describe("signing in", () => {
  it("returns to the page the visitor came for", async () => {
    visit("/todos?text=milk");
    expect(await screen.findByRole("heading", { level: 1, name: "Sign in" })).toBeDefined();

    await signInWith(TEST_EMAILS.signsIn, TEST_PASSWORD);

    expect(await screen.findByRole("heading", { level: 1, name: "Todos" }, { timeout: 3000 })).toBeDefined();
    expect(here()).toBe("/todos?text=milk");
  });

  it("goes home without a page to return to, and replaces the sign-in page in the history", async () => {
    visit("/auth/login");
    const steps = window.history.length;

    await signInWith(TEST_EMAILS.signsIn, TEST_PASSWORD);

    expect(await screen.findByRole("heading", { level: 1, name: "Web" }, { timeout: 3000 })).toBeDefined();
    expect(here()).toBe("/");
    expect(window.history.length).toBe(steps);
  });

  it("says the email or the password is wrong, without saying which, and keeps what was typed", async () => {
    visit("/auth/login");

    await signInWith("nobody@example.com", TEST_PASSWORD);

    expect(await screen.findByText("Email or password is incorrect.", {}, { timeout: 3000 })).toBeDefined();
    expect(screen.getByRole<HTMLInputElement>("textbox", { name: "Email" }).value).toBe("nobody@example.com");
    expect(here()).toBe("/auth/login");
  });

  it("asks an unverified account to verify its address first", async () => {
    visit("/auth/login?returnTo=%2Ftodos");

    await signInWith(TEST_EMAILS.unverified, TEST_PASSWORD);

    await waitFor(() => expect(window.location.pathname).toBe("/auth/verify-email"), { timeout: 3000 });
    expect(new URLSearchParams(window.location.search).get("email")).toBe(TEST_EMAILS.unverified);
    expect(new URLSearchParams(window.location.search).get("returnTo")).toBe("/todos");
  });

  it("signs in with a passkey", async () => {
    visit("/auth/login?returnTo=%2Ftodos");

    fireEvent.click(await screen.findByRole("button", { name: "Use a passkey" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Todos" }, { timeout: 3000 })).toBeDefined();
  });

  it("signs in with a provider", async () => {
    visit("/auth/login?returnTo=%2Ftodos");
    const providers = await screen.findByRole("group", { name: "Or continue with" });

    fireEvent.click(within(providers).getByRole("button", { name: "GitHub" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Todos" }, { timeout: 3000 })).toBeDefined();
  });

  it("emails a link to the address typed, and says so on the next page", async () => {
    visit("/auth/login?returnTo=%2Ftodos");
    fireEvent.change(await screen.findByRole("textbox", { name: "Email" }), { target: { value: TEST_EMAILS.signsIn } });

    fireEvent.click(screen.getByRole("button", { name: "Email me a link" }));

    await waitFor(() => expect(window.location.pathname).toBe("/auth/magic-link"), { timeout: 3000 });
    expect(new URLSearchParams(window.location.search).get("email")).toBe(TEST_EMAILS.signsIn);
  });

  it("shows the message a step left for it", async () => {
    const router = visit("/");
    await screen.findByRole("heading", { level: 1, name: "Web" });

    await router.navigate({ to: "/auth/login", state: { authNotice: "Your password is changed. Sign in with the new one." } });

    expect(await screen.findByText("Your password is changed. Sign in with the new one.")).toBeDefined();
  });

  it("leads to registering, still on the way to the page the visitor came for", async () => {
    visit("/auth/login?returnTo=%2Ftodos");

    fireEvent.click(await screen.findByRole("link", { name: "Create an account" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Create your account" })).toBeDefined();
    expect(here()).toBe("/auth/register?returnTo=%2Ftodos");
  });
});

describe("registering", () => {
  it("leads to verifying the email address", async () => {
    visit("/auth/register?returnTo=%2Ftodos");
    fireEvent.change(await screen.findByRole("textbox", { name: "Full name" }), { target: { value: "Sam Lee" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Email" }), { target: { value: "sam@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: TEST_PASSWORD } });
    fireEvent.click(screen.getByRole("checkbox"));

    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    await waitFor(() => expect(window.location.pathname).toBe("/auth/verify-email"), { timeout: 3000 });
    expect(new URLSearchParams(window.location.search).get("email")).toBe("sam@example.com");
  });

  it("opens the terms and the privacy policy in a new tab, so the form keeps what was typed", async () => {
    visit("/auth/register");

    await screen.findByRole("heading", { level: 1, name: "Create your account" });
    const terms = await screen.findByRole("link", { name: /^terms \(opens in a new tab\)$/u });
    const privacy = screen.getByRole("link", { name: /^privacy policy \(opens in a new tab\)$/u });

    expect([terms.getAttribute("href"), terms.getAttribute("target")]).toEqual(["/terms", "_blank"]);
    expect([privacy.getAttribute("href"), privacy.getAttribute("target")]).toEqual(["/privacy", "_blank"]);
  });

  it("signs up with a provider", async () => {
    visit("/auth/register?returnTo=%2Ftodos");
    const providers = await screen.findByRole("group", { name: "Or continue with" });

    fireEvent.click(within(providers).getByRole("button", { name: "Google" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Todos" }, { timeout: 3000 })).toBeDefined();
  });

  it("leads back to signing in", async () => {
    visit("/auth/register?returnTo=%2Ftodos");

    fireEvent.click(await screen.findByRole("link", { name: "Sign in" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Sign in" })).toBeDefined();
    expect(here()).toBe("/auth/login?returnTo=%2Ftodos");
  });
});
