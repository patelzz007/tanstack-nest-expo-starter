import { TEST_EMAILS, TEST_EXPIRED_TOKEN } from "@repo/auth/testing";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { startBrowser, stopBrowser, visit } from "../../../../test/auth/app";
import { signInBrowser } from "../../../../test/auth/session";

vi.mock("@tanstack/react-query-devtools", () => ({ ReactQueryDevtools: () => null }));

beforeEach(startBrowser);
afterEach(stopBrowser);

/** Long enough for the fake's latency in the browser. */
const SLOW = { timeout: 3000 };
const NEW_PASSWORD = "Another-horse-battery-8";

/** Presses `button` as a person does: focus moves to it first, which `fireEvent` alone would not do. */
function press(button: HTMLElement): void {
  button.focus();
  fireEvent.click(button);
}

/** Waits for the `h1` named `name`, and checks it has the focus, so a screen reader announces the new state. */
async function expectFocusedTitle(name: string): Promise<void> {
  const heading = await screen.findByRole("heading", { level: 1, name }, SLOW);
  await waitFor(() => expect(document.activeElement).toBe(heading));
}

describe("a page that changes its state in place", () => {
  it("focuses “Check your email” once the reset link is sent", async () => {
    visit("/auth/forgot-password");
    fireEvent.change(await screen.findByRole("textbox", { name: "Email" }), { target: { value: TEST_EMAILS.signsIn } });
    press(screen.getByRole("button", { name: "Send reset link" }));

    await expectFocusedTitle("Check your email");
  });

  it("focuses the expired state of a reset link", async () => {
    visit(`/auth/reset-password?token=${TEST_EXPIRED_TOKEN}`);
    fireEvent.change(await screen.findByLabelText("New password"), { target: { value: NEW_PASSWORD } });
    fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: NEW_PASSWORD } });
    press(screen.getByRole("button", { name: "Save password" }));

    await expectFocusedTitle("This link no longer works");
  });

  it.each(["/auth/verify-email", "/auth/magic-link"])("focuses the expired state of %s", async (page) => {
    visit(`${page}?token=${TEST_EXPIRED_TOKEN}`);

    await expectFocusedTitle("This link no longer works");
  });

  it.each(["/auth/verify-email", "/auth/magic-link"])(
    "focuses the expired state of %s after someone signed in chose Continue",
    async (page) => {
      await signInBrowser();
      visit(`${page}?token=${TEST_EXPIRED_TOKEN}`);
      press(await screen.findByRole("button", { name: "Continue" }));

      await expectFocusedTitle("This link no longer works");
    },
  );
});
