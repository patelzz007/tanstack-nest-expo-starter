import type { BackupCodes, TwoFactorSetup } from "@repo/contracts";
import { describe, expect, it } from "vite-plus/test";

import {
  addPasskey,
  AUTH_MESSAGES,
  type AddPasskeyOutcome,
  type AuthGateway,
  AuthUnavailableError,
  changePassword,
  confirmTwoFactorSetup,
  deleteAccount,
  disableTwoFactor,
  regenerateBackupCodes,
  removePasskey,
  signOut,
  signOutEverywhere,
  startTwoFactorSetup,
  updateProfile,
} from "../../src/index";
import {
  createMemorySessionStore,
  createFakeAuthGateway,
  TEST_BACKUP_CODE,
  TEST_EMAILS,
  TEST_PASSWORD,
  TEST_TWO_FACTOR_CODE,
} from "../../src/testing/index";

const NOW = 1_800_000_000_000;

/** The fake, signed in as alex. */
async function signedIn(): Promise<AuthGateway> {
  const gateway = createFakeAuthGateway({ sessionStore: createMemorySessionStore(), now: () => NOW });
  await gateway.signIn({ email: TEST_EMAILS.signsIn, password: TEST_PASSWORD });
  return gateway;
}

/** The fake with nobody signed in. */
function signedOut(): AuthGateway {
  return createFakeAuthGateway({ sessionStore: createMemorySessionStore(), now: () => NOW });
}

describe("account commands", () => {
  it("save the profile, and say when a new email waits for verification", async () => {
    const gateway = await signedIn();

    expect(await updateProfile(gateway, { name: "Alex M.", email: TEST_EMAILS.signsIn })).toMatchObject({
      kind: "done",
      message: "Your profile is saved.",
      value: { user: { name: "Alex M." } },
    });
    expect(await updateProfile(gateway, { name: "Alex M.", email: "alex.new@example.com" })).toMatchObject({
      kind: "done",
      message: "We sent a link to alex.new@example.com. Your email address changes when you open it.",
    });
  });

  it("change the password, or point at the current one when it is wrong", async () => {
    const gateway = await signedIn();
    const next = { password: "Another-horse-battery-8", confirmPassword: "Another-horse-battery-8" };

    expect(await changePassword(gateway, { ...next, currentPassword: TEST_PASSWORD })).toEqual({
      kind: "done",
      value: undefined,
      message: AUTH_MESSAGES.passwordChanged,
    });
    expect(await changePassword(gateway, { ...next, currentPassword: "wrong" })).toEqual({
      kind: "error",
      message: "Your current password is incorrect.",
      field: "currentPassword",
    });
  });

  it("set two-factor up, show the backup codes, regenerate them and turn it off", async () => {
    const gateway = await signedIn();

    expect(await startTwoFactorSetup(gateway)).toMatchObject({ kind: "done", value: { secret: "JBSWY3DPEHPK3PXP" } });
    expect(await confirmTwoFactorSetup(gateway, { code: "000000" })).toEqual({
      kind: "error",
      message: AUTH_MESSAGES.invalidCode,
      field: "code",
    });

    const enabled = await confirmTwoFactorSetup(gateway, { code: TEST_TWO_FACTOR_CODE });
    if (enabled.kind !== "done") throw new Error(enabled.kind);
    expect(enabled.value.session.user.twoFactorEnabled).toBe(true);
    expect(enabled.value.backupCodes).toContain(TEST_BACKUP_CODE);
    expect(await regenerateBackupCodes(gateway)).toMatchObject({ kind: "done", message: AUTH_MESSAGES.backupCodesRegenerated });

    expect(await disableTwoFactor(gateway, { code: "000000" })).toMatchObject({ kind: "error", field: "code" });
    expect(await disableTwoFactor(gateway, { code: TEST_TWO_FACTOR_CODE })).toMatchObject({
      kind: "done",
      value: { user: { twoFactorEnabled: false } },
    });
  });

  it("add and remove a passkey, and say when the prompt was closed", async () => {
    const gateway = await signedIn();

    const added = await addPasskey(gateway);
    if (added.kind !== "done") throw new Error(added.kind);
    expect(await removePasskey(gateway, added.value.id)).toEqual({
      kind: "done",
      value: undefined,
      message: AUTH_MESSAGES.passkeyRemoved,
    });

    const closed = { addPasskey: async (): Promise<AddPasskeyOutcome> => ({ kind: "cancelled" }) };
    expect(await addPasskey(closed)).toEqual({ kind: "error", message: "Adding a passkey was cancelled." });
  });

  it("sign out here and everywhere", async () => {
    expect(await signOut(await signedIn())).toMatchObject({ kind: "done", message: "You are signed out." });
    expect(await signOutEverywhere(await signedIn())).toMatchObject({
      kind: "done",
      message: "You are signed out on every device.",
    });
  });

  it("delete the account only with the password", async () => {
    const gateway = await signedIn();

    expect(await deleteAccount(gateway, { password: "wrong" })).toEqual({
      kind: "error",
      message: "That password is incorrect.",
      field: "password",
    });
    expect(await deleteAccount(gateway, { password: TEST_PASSWORD })).toMatchObject({ kind: "done" });
  });

  it("send someone whose session ended to sign in", async () => {
    expect(await updateProfile(signedOut(), { name: "A", email: "a@example.com" })).toEqual({
      kind: "signedOut",
      message: "Your session has ended. Sign in again.",
    });
    expect(await signOutEverywhere(signedOut())).toMatchObject({ kind: "signedOut" });
  });

  it("keep the form when the server cannot be reached, and let a bug through", async () => {
    const unreachable = {
      startTwoFactorSetup: async (): Promise<TwoFactorSetup> => {
        throw new AuthUnavailableError();
      },
    };
    expect(await startTwoFactorSetup(unreachable)).toEqual({ kind: "error", message: AUTH_MESSAGES.unavailable });

    const bug = new TypeError("bug");
    const broken = {
      regenerateBackupCodes: async (): Promise<BackupCodes> => {
        throw bug;
      },
    };
    await expect(regenerateBackupCodes(broken)).rejects.toBe(bug);
  });
});
