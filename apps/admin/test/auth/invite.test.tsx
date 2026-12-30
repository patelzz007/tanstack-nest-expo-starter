import { DEMO_INVITE, DEMO_INVITE_TOKEN } from "@repo/auth/mock";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { address, resetBrowser, stubBrowser, visit } from "./app";

vi.mock("@tanstack/react-query-devtools", () => ({ ReactQueryDevtools: () => null }));

beforeEach(stubBrowser);
afterEach(resetBrowser);

describe("accepting an invitation", () => {
  it("creates the invited admin's account and opens the admin app", async () => {
    visit(`/auth/accept-invite?token=${DEMO_INVITE_TOKEN}`);

    expect(await screen.findByRole("heading", { level: 1, name: "Accept your invitation" })).toBeDefined();
    expect(screen.getByText(`${DEMO_INVITE.invitedBy} invited you to the admin app.`, { exact: false })).toBeDefined();
    const email = screen.getByRole("textbox", { name: "Email" });
    expect([email.getAttribute("value"), email.hasAttribute("readonly")]).toEqual([DEMO_INVITE.email, true]);
    await userEvent.type(screen.getByRole("textbox", { name: "Full name" }), "Sam Okafor");
    await userEvent.type(screen.getByLabelText("Password"), "Correct-horse-battery-8x");
    await userEvent.type(screen.getByLabelText("Confirm password"), "Correct-horse-battery-8x{Enter}");

    expect(await screen.findByText("API status: ok")).toBeDefined();
    expect(address()).toBe("/");
  });

  it("says when the invitation has expired, and leads to sign in", async () => {
    visit("/auth/accept-invite?token=mock.old");

    expect(await screen.findByRole("heading", { level: 1, name: "This invitation has expired" })).toBeDefined();
    expect(screen.getByText("This invitation has expired or was used already. Ask an admin to send a new one.")).toBeDefined();
    await userEvent.click(screen.getByRole("link", { name: "Go to sign in" }));
    await waitFor(() => expect(address()).toBe("/auth/login"));
  });

  it("keeps the page asked for on its way to sign in", async () => {
    visit("/auth/accept-invite?token=mock.old&returnTo=%2Ftodos");

    expect((await screen.findByRole("link", { name: "Go to sign in" })).getAttribute("href")).toBe(
      "/auth/login?returnTo=%2Ftodos",
    );
  });

  it("treats the page without a token as an expired invitation", async () => {
    visit("/auth/accept-invite");

    expect(await screen.findByRole("heading", { level: 1, name: "This invitation has expired" })).toBeDefined();
  });

  it("is linked from the sign-in page while the demo runs", async () => {
    visit("/auth/login");

    expect((await screen.findByRole("link", { name: "Open the demo invitation" })).getAttribute("href")).toBe(
      `/auth/accept-invite?token=${encodeURIComponent(DEMO_INVITE_TOKEN)}`,
    );
  });
});
