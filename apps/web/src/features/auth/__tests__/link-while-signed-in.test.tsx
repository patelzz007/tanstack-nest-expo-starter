import { TEST_EMAILS, testTokenFor } from "@repo/auth/testing";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { here, startBrowser, stopBrowser, visit } from "../../../../test/auth/app";
import { signInBrowser } from "../../../../test/auth/session";

vi.mock("@tanstack/react-query-devtools", () => ({ ReactQueryDevtools: () => null }));

beforeEach(startBrowser);
afterEach(stopBrowser);

/** Long enough for the fake's latency in the browser. */
const SLOW = { timeout: 3000 };

/** A link of the fake's emails to another account than the one signed in. */
function linkFor(purpose: "verifyEmail" | "magicLink"): string {
  return encodeURIComponent(testTokenFor(purpose, "sam@example.com", Date.now(), "Sam Lee"));
}

/** The pages of an emailed link that signs in. */
const LINK_PAGES: readonly {
  readonly page: string;
  readonly purpose: "verifyEmail" | "magicLink";
  readonly question: string;
}[] = [
  { page: "/auth/verify-email", purpose: "verifyEmail", question: "Open this verification link?" },
  { page: "/auth/magic-link", purpose: "magicLink", question: "Sign in with this link?" },
];

describe.each(LINK_PAGES)("$page, opened by someone signed in already", ({ page, purpose, question }) => {
  it("asks before it signs in with the account the link was sent to", async () => {
    await signInBrowser();
    const router = visit(`${page}?token=${linkFor(purpose)}&returnTo=%2Ftodos`);

    expect(await screen.findByRole("heading", { level: 1, name: question })).toBeDefined();
    // The subtitle asks for a choice; the panel's sentence below says who is signed in, so the subtitle does not.
    expect(screen.getByText("Choose which account to use.")).toBeDefined();
    expect(screen.queryByText("You are signed in already.")).toBeNull();
    expect(
      await screen.findByText(
        `You are signed in as ${TEST_EMAILS.signsIn}. Opening this link signs you in with the account it was sent to.`,
      ),
    ).toBeDefined();
    // Nothing has run yet: the session is still the first account's.
    expect(router.state.matches.at(0)?.context.session?.user.email).toBe(TEST_EMAILS.signsIn);
  });

  it("stays signed in, and goes on to where the visitor was headed", async () => {
    await signInBrowser();
    const router = visit(`${page}?token=${linkFor(purpose)}&returnTo=%2Ftodos`);

    fireEvent.click(await screen.findByRole("button", { name: `Stay signed in as ${TEST_EMAILS.signsIn}` }));

    expect(await screen.findByRole("heading", { level: 1, name: "Todos" }, SLOW)).toBeDefined();
    expect(router.state.matches.at(0)?.context.session?.user.email).toBe(TEST_EMAILS.signsIn);
  });

  it("opens the link on Continue, which signs in with the other account", async () => {
    await signInBrowser();
    const router = visit(`${page}?token=${linkFor(purpose)}&returnTo=%2Ftodos`);

    fireEvent.click(await screen.findByRole("button", { name: "Continue" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Todos" }, SLOW)).toBeDefined();
    await waitFor(() => expect(router.state.matches.at(0)?.context.session?.user.email).toBe("sam@example.com"));
    expect(here()).toBe("/todos");
  });
});
