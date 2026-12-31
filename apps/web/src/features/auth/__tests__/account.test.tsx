import { AUTH_MESSAGES, AuthUnavailableError } from "@repo/auth";
import { TEST_PASSWORD, TEST_TWO_FACTOR_CODE } from "@repo/auth/testing";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../../packages/ui/test/axe";
import { here, startBrowser, stopBrowser, visit } from "../../../../test/auth/app";
import { signInBrowser, signOutBrowser } from "../../../../test/auth/session";

vi.mock("@tanstack/react-query-devtools", () => ({ ReactQueryDevtools: () => null }));

beforeEach(() => {
  startBrowser();
  document.elementFromPoint = (): null => null;
});
afterEach(stopBrowser);

/** Long enough for the fake's latency in the browser. */
const SLOW = { timeout: 3000 };

/** The account section titled `name`. */
function section(name: string): HTMLElement {
  return screen.getByRole("region", { name });
}

describe("the account pages", () => {
  it.each(["/account", "/account/security"])("send a signed-out visitor from %s to sign in, and back", async (path) => {
    visit(path);

    expect(await screen.findByRole("heading", { level: 1, name: "Sign in" })).toBeDefined();
    expect(here()).toBe(`/auth/login?returnTo=${encodeURIComponent(path)}`);
  });

  it("show the profile, with the page marked in the menu, and no serious accessibility issue", async () => {
    await signInBrowser();
    visit("/account");

    expect(await screen.findByRole("heading", { level: 1, name: "Account" })).toBeDefined();
    const menu = screen.getByRole("navigation", { name: "Account" });
    expect(within(menu).getByRole("link", { name: "Profile" }).getAttribute("aria-current")).toBe("page");
    expect(within(menu).getByRole("link", { name: "Security" }).getAttribute("aria-current")).toBeNull();
    expect(screen.getByDisplayValue("Alex Morgan")).toBe(screen.getByRole("textbox", { name: "Full name" }));
    expect(await accessibilityViolations(document.body)).toEqual([]);
  });

  it("save a new name, and show it once the session is read again", async () => {
    await signInBrowser();
    const router = visit("/account");
    fireEvent.change(await screen.findByRole("textbox", { name: "Full name" }), { target: { value: "Alex Rivera" } });

    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText(AUTH_MESSAGES.profileSaved, {}, SLOW)).toBeDefined();
    await waitFor(() => expect(router.state.matches.at(-1)?.context.session?.user.name).toBe("Alex Rivera"));
  });

  it("delete the account once the password is confirmed, and say so at sign in", async () => {
    await signInBrowser();
    visit("/account");
    fireEvent.click(await screen.findByRole("button", { name: "Delete account" }));
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.change(within(dialog).getByLabelText("Password"), { target: { value: TEST_PASSWORD } });

    fireEvent.click(within(dialog).getByRole("button", { name: "Delete my account" }));

    expect(await screen.findByText(AUTH_MESSAGES.accountDeleted, {}, SLOW)).toBeDefined();
    expect(here()).toBe("/auth/login");
  });

  it("send someone whose session ended under the page to sign in, and back here", async () => {
    await signInBrowser();
    visit("/account");
    await screen.findByRole("textbox", { name: "Full name" });
    signOutBrowser();

    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText(AUTH_MESSAGES.signedOut, {}, SLOW)).toBeDefined();
    expect(here()).toBe("/auth/login?returnTo=%2Faccount");
  });

  it("keep someone signed in when signing out fails, and say why", async () => {
    await signInBrowser();
    const router = visit("/account");
    vi.spyOn(router.options.context.auth, "signOut").mockRejectedValue(new AuthUnavailableError());

    fireEvent.click(await screen.findByRole("button", { name: "Sign out" }));

    expect((await screen.findAllByText(AUTH_MESSAGES.unavailable)).length).toBeGreaterThan(0);
    expect(here()).toBe("/account");
  });

  it("sign out from the menu, saying so at sign in", async () => {
    await signInBrowser();
    visit("/account");

    fireEvent.click(await screen.findByRole("button", { name: "Sign out" }));

    expect(await screen.findByText(AUTH_MESSAGES.signedOutHere, {}, SLOW)).toBeDefined();
    expect(here()).toBe("/auth/login");
  });
});

describe("the security page", () => {
  it("changes the password", async () => {
    await signInBrowser();
    visit("/account/security");
    const password = await screen.findByRole("region", { name: "Password" });
    fireEvent.change(within(password).getByLabelText("Current password"), { target: { value: TEST_PASSWORD } });
    fireEvent.change(within(password).getByLabelText("New password"), { target: { value: "Another-horse-battery-8" } });
    fireEvent.change(within(password).getByLabelText("Confirm new password"), {
      target: { value: "Another-horse-battery-8" },
    });

    fireEvent.click(within(password).getByRole("button", { name: "Change password" }));

    expect(await within(password).findByText(AUTH_MESSAGES.passwordChanged, {}, SLOW)).toBeDefined();
  });

  it("turns two-factor authentication on, and shows it on once the session is read again", async () => {
    await signInBrowser();
    const router = visit("/account/security");
    fireEvent.click(await screen.findByRole("button", { name: "Set up two-factor authentication" }));
    const twoFactor = section("Two-factor authentication");
    fireEvent.change(await within(twoFactor).findByLabelText("Code from the app", {}, SLOW), {
      target: { value: TEST_TWO_FACTOR_CODE },
    });

    fireEvent.click(within(twoFactor).getByRole("button", { name: "Turn on" }));

    expect(await within(twoFactor).findByText(AUTH_MESSAGES.twoFactorEnabled, {}, SLOW)).toBeDefined();
    await waitFor(() => expect(router.state.matches.at(-1)?.context.session?.user.twoFactorEnabled).toBe(true));
  });

  it("gets new backup codes, then turns two-factor authentication off with a code", async () => {
    await signInBrowser();
    const router = visit("/account/security");
    fireEvent.click(await screen.findByRole("button", { name: "Set up two-factor authentication" }));
    const twoFactor = section("Two-factor authentication");
    fireEvent.change(await within(twoFactor).findByLabelText("Code from the app", {}, SLOW), {
      target: { value: TEST_TWO_FACTOR_CODE },
    });
    fireEvent.click(within(twoFactor).getByRole("button", { name: "Turn on" }));
    fireEvent.click(await within(twoFactor).findByRole("button", { name: "I have saved them" }, SLOW));

    fireEvent.click(within(twoFactor).getByRole("button", { name: "Get new backup codes" }));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Get new codes" }));
    expect(await screen.findByText(AUTH_MESSAGES.backupCodesRegenerated, {}, SLOW)).toBeDefined();
    fireEvent.click(await within(twoFactor).findByRole("button", { name: "I have saved them" }));
    fireEvent.click(within(twoFactor).getByRole("button", { name: "Turn off" }));
    fireEvent.change(within(twoFactor).getByLabelText("Code from the app"), { target: { value: TEST_TWO_FACTOR_CODE } });
    fireEvent.click(within(twoFactor).getByRole("button", { name: "Turn off" }));

    expect(await within(twoFactor).findByText(AUTH_MESSAGES.twoFactorDisabled, {}, SLOW)).toBeDefined();
    await waitFor(() => expect(router.state.matches.at(-1)?.context.session?.user.twoFactorEnabled).toBe(false));
  });

  it("adds a passkey and removes it, reading the list again each time", async () => {
    await signInBrowser();
    visit("/account/security");
    const passkeys = await screen.findByRole("region", { name: "Passkeys" });
    fireEvent.click(within(passkeys).getByRole("button", { name: "Add a passkey" }));
    expect(await within(passkeys).findByText("Passkey on this device", {}, SLOW)).toBeDefined();

    fireEvent.click(within(passkeys).getByRole("button", { name: "Remove Passkey on this device" }));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Remove passkey" }));

    await waitFor(() => expect(within(passkeys).queryByText("Passkey on this device")).toBeNull(), SLOW);
  });

  it("adds a passkey, and lists it once the passkeys are read again", async () => {
    await signInBrowser();
    visit("/account/security");
    const passkeys = await screen.findByRole("region", { name: "Passkeys" });

    fireEvent.click(within(passkeys).getByRole("button", { name: "Add a passkey" }));

    expect(await within(passkeys).findByText("Passkey on this device", {}, SLOW)).toBeDefined();
  });

  it("signs out everywhere, saying so at sign in", async () => {
    await signInBrowser();
    visit("/account/security");
    fireEvent.click(await screen.findByRole("button", { name: "Sign out everywhere" }));
    const dialog = await screen.findByRole("alertdialog");

    fireEvent.click(within(dialog).getByRole("button", { name: "Sign out everywhere" }));

    expect(await screen.findByText(AUTH_MESSAGES.signedOutEverywhere, {}, SLOW)).toBeDefined();
    expect(here()).toBe("/auth/login");
  });
});

describe("the home page", () => {
  it("offers to sign in, or the account once signed in", async () => {
    visit("/");
    expect(await screen.findByRole("link", { name: "Sign in" })).toBeDefined();
    stopBrowser();

    startBrowser();
    await signInBrowser();
    visit("/");
    fireEvent.click(await screen.findByRole("link", { name: "Account" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Account" })).toBeDefined();
  });
});
