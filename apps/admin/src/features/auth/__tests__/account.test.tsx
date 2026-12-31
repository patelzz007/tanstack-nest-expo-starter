import { AUTH_MESSAGES } from "@repo/auth";
import { TEST_PASSWORD, TEST_TWO_FACTOR_CODE } from "@repo/auth/testing";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../../packages/ui/test/axe";
import { address, resetBrowser, stubBrowser, visit } from "../../../../test/auth/app";
import { signInBrowser, signOutBrowser } from "../../../../test/auth/sessions";

vi.mock("@tanstack/react-query-devtools", () => ({ ReactQueryDevtools: () => null }));

beforeEach(stubBrowser);
afterEach(resetBrowser);

/** Long enough for the fake's latency in the browser. */
const SLOW = { timeout: 3000 };

/** The account section titled `name`. */
function section(name: string): HTMLElement {
  return screen.getByRole("region", { name });
}

describe("the admin account pages", () => {
  it.each(["/account", "/account/security"])("send someone signed out from %s to sign in, and back", async (path) => {
    visit(path);

    expect(await screen.findByRole("heading", { level: 1, name: "Sign in to admin" })).toBeDefined();
    expect(address()).toBe(`/auth/login?returnTo=${encodeURIComponent(path)}`);
  });

  it("refuse an account without the admin role", async () => {
    await signInBrowser("user");
    visit("/account");

    expect(await screen.findByRole("heading", { level: 1, name: "This account has no admin access" })).toBeDefined();
  });

  it("are linked from the home page", async () => {
    await signInBrowser("admin");
    visit("/");
    fireEvent.click(await screen.findByRole("link", { name: "Your account" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Account" })).toBeDefined();
  });

  it("show the profile, with the page marked in the menu, no way to delete it, and no serious accessibility issue", async () => {
    await signInBrowser("admin");
    visit("/account");

    expect(await screen.findByRole("heading", { level: 1, name: "Account" })).toBeDefined();
    const menu = screen.getByRole("navigation", { name: "Account" });
    expect(within(menu).getByRole("link", { name: "Profile" }).getAttribute("aria-current")).toBe("page");
    expect(within(menu).getByRole("link", { name: "Security" }).getAttribute("aria-current")).toBeNull();
    expect(screen.getByDisplayValue("Riley Chen")).toBe(screen.getByRole("textbox", { name: "Full name" }));
    expect(screen.queryByRole("button", { name: "Delete account" })).toBeNull();
    expect(await accessibilityViolations(document.body)).toEqual([]);
  });

  it("save a new name, and keep it once the session is read again", async () => {
    await signInBrowser("admin");
    visit("/account");
    fireEvent.change(await screen.findByRole("textbox", { name: "Full name" }), { target: { value: "Riley Okafor" } });

    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText(AUTH_MESSAGES.profileSaved, {}, SLOW)).toBeDefined();
    fireEvent.click(screen.getByRole("link", { name: "Security" }));
    fireEvent.click(await screen.findByRole("link", { name: "Profile" }));
    expect(await screen.findByDisplayValue("Riley Okafor")).toBeDefined();
  });

  it("show the email address read-only, and save the name without starting a change of address", async () => {
    await signInBrowser("admin");
    visit("/account");
    const email = await screen.findByRole("textbox", { name: "Email" });
    expect(email.hasAttribute("readonly")).toBe(true);
    expect(screen.getByText("Ask another admin to change the address you sign in with.")).toBeDefined();
    fireEvent.change(email, { target: { value: "riley@elsewhere.example" } });

    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText(AUTH_MESSAGES.profileSaved, {}, SLOW)).toBeDefined();
    expect(screen.queryByText(AUTH_MESSAGES.emailChangeSent("riley@elsewhere.example"))).toBeNull();
  });

  it("send an admin whose session ended under the page to sign in, and back here", async () => {
    await signInBrowser("admin");
    visit("/account");
    await screen.findByRole("textbox", { name: "Full name" });
    signOutBrowser();

    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText(AUTH_MESSAGES.signedOut, {}, SLOW)).toBeDefined();
    expect(address()).toBe("/auth/login?returnTo=%2Faccount");
  });

  it("sign out from the header, saying so at sign in", async () => {
    await signInBrowser("admin");
    visit("/account");

    fireEvent.click(await screen.findByRole("button", { name: "Sign out" }));

    expect(await screen.findByText(AUTH_MESSAGES.signedOutHere, {}, SLOW)).toBeDefined();
    expect(address()).toBe("/auth/login");
  });
});

describe("the admin security page", () => {
  it("changes the password", async () => {
    await signInBrowser("admin");
    visit("/account/security");
    const password = await screen.findByRole("region", { name: "Password" });
    fireEvent.change(within(password).getByLabelText("Current password"), { target: { value: TEST_PASSWORD } });
    fireEvent.change(within(password).getByLabelText("New password"), { target: { value: "Another-horse-battery-8" } });
    fireEvent.change(within(password).getByLabelText("Confirm new password"), { target: { value: "Another-horse-battery-8" } });

    fireEvent.click(within(password).getByRole("button", { name: "Change password" }));

    expect(await within(password).findByText(AUTH_MESSAGES.passwordChanged, {}, SLOW)).toBeDefined();
  });

  it("turns two-factor authentication off with a code, and shows it off once the session is read again", async () => {
    await signInBrowser("admin");
    visit("/account/security");
    const twoFactor = await screen.findByRole("region", { name: "Two-factor authentication" });
    fireEvent.click(within(twoFactor).getByRole("button", { name: "Turn off" }));
    fireEvent.change(within(twoFactor).getByLabelText("Code from the app"), { target: { value: TEST_TWO_FACTOR_CODE } });

    fireEvent.click(within(twoFactor).getByRole("button", { name: "Turn off" }));

    expect(await within(twoFactor).findByText(AUTH_MESSAGES.twoFactorDisabled, {}, SLOW)).toBeDefined();
    await waitFor(() =>
      expect(within(section("Two-factor authentication")).queryByRole("button", { name: "Turn off" })).toBeNull(),
    );
  });

  it("gets new backup codes, then turns two-factor authentication off and on again", async () => {
    await signInBrowser("admin");
    visit("/account/security");
    const twoFactor = await screen.findByRole("region", { name: "Two-factor authentication" });
    fireEvent.click(within(twoFactor).getByRole("button", { name: "Get new backup codes" }));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Get new codes" }));
    expect(await screen.findByText(AUTH_MESSAGES.backupCodesRegenerated, {}, SLOW)).toBeDefined();
    fireEvent.click(await within(twoFactor).findByRole("button", { name: "I have saved them" }));
    fireEvent.click(within(twoFactor).getByRole("button", { name: "Turn off" }));
    fireEvent.change(within(twoFactor).getByLabelText("Code from the app"), { target: { value: TEST_TWO_FACTOR_CODE } });
    fireEvent.click(within(twoFactor).getByRole("button", { name: "Turn off" }));
    expect(await within(twoFactor).findByText(AUTH_MESSAGES.twoFactorDisabled, {}, SLOW)).toBeDefined();

    fireEvent.click(await within(twoFactor).findByRole("button", { name: "Set up two-factor authentication" }, SLOW));
    fireEvent.change(await within(twoFactor).findByLabelText("Code from the app", {}, SLOW), {
      target: { value: TEST_TWO_FACTOR_CODE },
    });
    fireEvent.click(within(twoFactor).getByRole("button", { name: "Turn on" }));

    expect(await within(twoFactor).findByText(AUTH_MESSAGES.twoFactorEnabled, {}, SLOW)).toBeDefined();
  });

  it("adds a passkey and removes it, reading the list again each time", async () => {
    await signInBrowser("admin");
    visit("/account/security");
    const passkeys = await screen.findByRole("region", { name: "Passkeys" });
    fireEvent.click(within(passkeys).getByRole("button", { name: "Add a passkey" }));
    expect(await within(passkeys).findByText("Passkey on this device", {}, SLOW)).toBeDefined();

    fireEvent.click(within(passkeys).getByRole("button", { name: "Remove Passkey on this device" }));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Remove passkey" }));

    await waitFor(() => expect(within(passkeys).queryByText("Passkey on this device")).toBeNull(), SLOW);
  });

  it("signs out everywhere, saying so at sign in", async () => {
    await signInBrowser("admin");
    visit("/account/security");
    fireEvent.click(await screen.findByRole("button", { name: "Sign out everywhere" }));
    const dialog = await screen.findByRole("alertdialog");

    fireEvent.click(within(dialog).getByRole("button", { name: "Sign out everywhere" }));

    expect(await screen.findByText(AUTH_MESSAGES.signedOutEverywhere, {}, SLOW)).toBeDefined();
    expect(address()).toBe("/auth/login");
  });
});
