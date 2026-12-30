import { DEMO_BACKUP_CODE, DEMO_EMAILS, DEMO_PASSWORD, DEMO_TWO_FACTOR_CODE } from "@repo/auth/mock";
import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { startBrowser, stopBrowser, visit } from "./app";

vi.mock("@tanstack/react-query-devtools", () => ({ ReactQueryDevtools: () => null }));

/** Long enough for the mock's latency in the browser. */
const SLOW = { timeout: 3000 };

describe("the demo notes on the pages", () => {
  beforeEach(() => {
    startBrowser();
    document.elementFromPoint = (): null => null;
  });
  afterEach(stopBrowser);

  it("give the password and the addresses to try under the sign-in form", async () => {
    visit("/auth/login");

    const note = await screen.findByText("Demo mode");
    const details = note.closest("details");
    expect(details?.open).toBe(false);
    expect(within(details ?? document.body).getByText(DEMO_PASSWORD)).toBeDefined();
    expect(within(details ?? document.body).getByText(DEMO_EMAILS.twoFactor)).toBeDefined();
  });

  it("give the codes under the two-factor form", async () => {
    visit("/auth/2fa?challenge=mock.abc");

    await screen.findByText("Demo mode");
    expect(screen.getByText(DEMO_TWO_FACTOR_CODE)).toBeDefined();
    expect(screen.getByText(DEMO_BACKUP_CODE)).toBeDefined();
  });

  it("give the link the email would have carried, open, once it is on its way", async () => {
    visit("/auth/forgot-password");
    fireEvent.change(await screen.findByRole("textbox", { name: "Email" }), { target: { value: DEMO_EMAILS.signsIn } });
    fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));
    await screen.findByRole("heading", { level: 1, name: "Check your email" }, SLOW);

    const link = await screen.findByRole("link", { name: "Open the link" }, SLOW);
    expect(link.getAttribute("href")).toMatch(/^\/auth\/reset-password\?token=mock\./u);
    expect(link.closest("details")?.open).toBe(true);
  });

  it.each([
    { path: "/auth/verify-email?email=sam%40example.com", page: "/auth/verify-email" },
    { path: "/auth/magic-link?email=sam%40example.com", page: "/auth/magic-link" },
  ])("give the link on $page", async ({ path, page }) => {
    visit(path);

    const link = await screen.findByRole("link", { name: "Open the link" });
    expect(link.getAttribute("href")?.startsWith(`${page}?token=mock.`)).toBe(true);
  });
});

describe("the demo link after registering", () => {
  beforeEach(startBrowser);
  afterEach(stopBrowser);

  it("carries the name typed in, so the account it verifies has it", async () => {
    visit("/auth/register");
    fireEvent.change(await screen.findByRole("textbox", { name: "Full name" }), { target: { value: "Sam Lee" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Email" }), { target: { value: "sam@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: DEMO_PASSWORD } });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    const link = await screen.findByRole("link", { name: "Open the link" }, SLOW);
    const token = new URL(link.getAttribute("href") ?? "", window.location.origin).searchParams.get("token") ?? "";
    const value: { readonly name?: string } = JSON.parse(
      atob(token.slice("mock.".length).replaceAll("-", "+").replaceAll("_", "/")),
    );
    expect(value.name).toBe("Sam Lee");
  });
});
