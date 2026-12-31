import { AUTH_MESSAGES } from "@repo/auth";
import { TEST_BACKUP_CODE, TEST_EMAILS, TEST_EXPIRED_TOKEN, TEST_PASSWORD, TEST_TWO_FACTOR_CODE } from "@repo/auth/testing";
import { fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { here, startBrowser, stopBrowser, visit } from "../../../../test/auth/app";

vi.mock("@tanstack/react-query-devtools", () => ({ ReactQueryDevtools: () => null }));

beforeEach(() => {
  startBrowser();
  // The code's input asks where the pointer is, which jsdom does not know.
  document.elementFromPoint = (): null => null;
});
afterEach(stopBrowser);

/** Long enough for the fake's latency in the browser. */
const SLOW = { timeout: 3000 };

/** Signs in as the test account with two-factor authentication on, from the sign-in page of `href`. */
async function signInWithTwoFactor(href: string): Promise<void> {
  visit(href);
  fireEvent.change(await screen.findByRole("textbox", { name: "Email" }), { target: { value: TEST_EMAILS.twoFactor } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: TEST_PASSWORD } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  const heading = await screen.findByRole("heading", { level: 1, name: "Two-factor authentication" }, SLOW);
  // The page changed without a load: its title has the focus, so Tab goes on to the code.
  expect(document.activeElement).toBe(heading);
}

describe("two-factor authentication", () => {
  it("follows a password, and returns to the page the visitor came for once the code is right", async () => {
    await signInWithTwoFactor("/auth/login?returnTo=%2Ftodos");
    expect(here()).toMatch(/^\/auth\/2fa\?challenge=.+&returnTo=%2Ftodos$/u);

    fireEvent.change(screen.getByRole("textbox", { name: "Authentication code" }), {
      target: { value: TEST_TWO_FACTOR_CODE },
    });
    fireEvent.click(screen.getByRole("button", { name: "Verify" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Todos" }, SLOW)).toBeDefined();
  });

  it("takes a backup code instead, and says what it asks for", async () => {
    await signInWithTwoFactor("/auth/login");
    expect(screen.getByText("Enter the 6-digit code from your authenticator app.")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Use a backup code instead" }));
    expect(screen.getByText(/Enter one of the backup codes you saved/u)).toBeDefined();
    fireEvent.change(screen.getByLabelText("Backup code"), { target: { value: TEST_BACKUP_CODE } });
    fireEvent.click(screen.getByRole("button", { name: "Verify" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Web" }, SLOW)).toBeDefined();
    expect(here()).toBe("/");
  });

  it("starts over at sign in, saying why, once the challenge has expired", async () => {
    visit(`/auth/2fa?challenge=${TEST_EXPIRED_TOKEN}&returnTo=%2Ftodos`);
    fireEvent.change(await screen.findByRole("textbox", { name: "Authentication code" }), {
      target: { value: TEST_TWO_FACTOR_CODE },
    });

    fireEvent.click(screen.getByRole("button", { name: "Verify" }));

    expect(await screen.findByText(AUTH_MESSAGES.challengeExpired, {}, SLOW)).toBeDefined();
    expect(here()).toBe("/auth/login?returnTo=%2Ftodos");
  });

  it("starts over at sign in without a challenge", async () => {
    visit("/auth/2fa?returnTo=%2Ftodos");

    expect(await screen.findByRole("heading", { level: 1, name: "Sign in" })).toBeDefined();
    expect(here()).toBe("/auth/login?returnTo=%2Ftodos");
  });
});
