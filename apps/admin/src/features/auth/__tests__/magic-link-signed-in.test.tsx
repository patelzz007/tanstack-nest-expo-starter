import { TEST_EMAILS, testTokenFor } from "@repo/auth/testing";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { address, resetBrowser, stubBrowser, visit } from "../../../../test/auth/app";
import { TEST_SESSION_COOKIE } from "../../../../test/auth/fake-gateway";
import { signInBrowser } from "../../../../test/auth/sessions";

vi.mock("@tanstack/react-query-devtools", () => ({ ReactQueryDevtools: () => null }));

beforeEach(stubBrowser);
afterEach(resetBrowser);

/** The magic-link page for a fresh link to `email`, coming back to the todos. */
function linkPage(email: string): string {
  return `/auth/magic-link?token=${testTokenFor("magicLink", email, Date.now())}&returnTo=%2Ftodos`;
}

describe("a sign-in link opened by someone signed in already", () => {
  it("is not opened until they say so", async () => {
    await signInBrowser("admin");
    visit(linkPage(TEST_EMAILS.signsIn));

    expect(await screen.findByRole("heading", { level: 1, name: "Sign in with this link?" })).toBeDefined();
    expect(
      screen.getByText(
        `You are signed in as ${TEST_EMAILS.admin}. Opening this link signs you in with the account it was sent to.`,
      ),
    ).toBeDefined();
    expect(address().startsWith("/auth/magic-link")).toBe(true);
    // Long after a server would have answered, the link has still not been opened: the admin is still the one signed in.
    const session = document.cookie;
    await new Promise<void>((resolve): void => {
      setTimeout(resolve, 1000);
    });
    expect(screen.getByRole("heading", { level: 1, name: "Sign in with this link?" })).toBeDefined();
    expect(document.cookie).toBe(session);
    expect(session).toContain(`${TEST_SESSION_COOKIE}=`);
  });

  it("leaves them signed in as they are, on the page they came for", async () => {
    await signInBrowser("admin");
    visit(linkPage(TEST_EMAILS.signsIn));

    await userEvent.click(await screen.findByRole("button", { name: `Stay signed in as ${TEST_EMAILS.admin}` }));

    await waitFor(() => expect(address()).toBe("/todos"));
    expect(await screen.findByRole("heading", { level: 1, name: "Todos" })).toBeDefined();
  });

  it("signs in with the link's account once they continue", async () => {
    await signInBrowser("admin");
    visit(linkPage(TEST_EMAILS.signsIn));

    await userEvent.click(await screen.findByRole("button", { name: "Continue" }));

    expect(await screen.findByRole("heading", { level: 1, name: "This account has no admin access" })).toBeDefined();
    expect(address()).toBe("/auth/no-access?returnTo=%2Ftodos");
  });
});
