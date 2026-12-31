// A page that changes its own state, such as "Forgot your password?" becoming "Check your email", keeps its route; the
// new state's title must still take the focus, or the focus falls to the page and a screen reader says nothing.
import { TEST_EMAILS, TEST_EXPIRED_TOKEN } from "@repo/auth/testing";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { resetBrowser, stubBrowser, visit } from "../../../../test/auth/app";
import { signInBrowser } from "../../../../test/auth/sessions";

vi.mock("@tanstack/react-query-devtools", () => ({ ReactQueryDevtools: () => null }));

beforeEach(stubBrowser);
afterEach(resetBrowser);

/** The page's `h1` named `name`, once it is there. */
async function title(name: string): Promise<HTMLElement> {
  return screen.findByRole("heading", { level: 1, name }, { timeout: 3000 });
}

describe("the title of a page that changes its state", () => {
  it("is focused when a reset link is on its way", async () => {
    visit("/auth/forgot-password");
    await userEvent.type(await screen.findByRole("textbox", { name: "Email" }), `${TEST_EMAILS.admin}{Enter}`);

    const heading = await title("Check your email");
    await waitFor(() => expect(document.activeElement).toBe(heading));
  });

  it("is focused when a sign-in link turns out to have expired after someone signed in says to open it", async () => {
    await signInBrowser("admin");
    visit(`/auth/magic-link?token=${TEST_EXPIRED_TOKEN}`);
    // The button that has the focus goes away with the question.
    await userEvent.click(await screen.findByRole("button", { name: "Continue" }));

    const heading = await title("This link has expired");
    await waitFor(() => expect(document.activeElement).toBe(heading));
  });
});
