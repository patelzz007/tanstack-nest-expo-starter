import type { AcceptInviteInput, ChangePasswordInput, RegisterInput, ResetPasswordInput } from "@repo/contracts";
import { describe, expect, it } from "vite-plus/test";

import {
  AUTH_MESSAGES,
  AuthNotConnectedError,
  AuthUnavailableError,
  changePassword,
  createSessionState,
  createUnconnectedAuthGateway,
  register,
  requestPasswordReset,
  signIn,
  signInWithProvider,
  SignedOutError,
  unavailableMessage,
} from "../src/index";

const PASSWORD = "Long-enough-1";
const REGISTER: RegisterInput = { name: "Someone", email: "someone@example.com", password: PASSWORD, acceptTerms: true };
const NEW_PASSWORD: ResetPasswordInput = { password: PASSWORD, confirmPassword: PASSWORD };
const NEW_PASSWORD_WITH_NAME: AcceptInviteInput = { name: "Someone", ...NEW_PASSWORD };
const CHANGE_PASSWORD: ChangePasswordInput = { currentPassword: "Old-password-1", ...NEW_PASSWORD };

describe("createUnconnectedAuthGateway", () => {
  it("has nobody signed in", async () => {
    const gateway = createUnconnectedAuthGateway();
    const session = createSessionState(gateway);
    await session.refresh();

    expect(await gateway.getSession()).toBeNull();
    expect(session.getSnapshot()).toEqual({ status: "signedOut" });
    await expect(gateway.listPasskeys()).rejects.toBeInstanceOf(SignedOutError);
  });

  it("fails every command and the invitation lookup as a server that is not there", async () => {
    const gateway = createUnconnectedAuthGateway();
    const commands = [
      gateway.getInvite("token"),
      gateway.signIn({ email: "someone@example.com", password: PASSWORD }),
      gateway.verifyTwoFactor("challenge", { code: "000000" }),
      gateway.redeemBackupCode("challenge", { code: "AAAA-0000" }),
      gateway.requestMagicLink({ email: "someone@example.com" }),
      gateway.signInWithMagicLink("token"),
      gateway.signInWithPasskey(),
      gateway.signInWithProvider("google"),
      gateway.register(REGISTER),
      gateway.verifyEmail("token"),
      gateway.resendVerification("someone@example.com"),
      gateway.acceptInvite("token", NEW_PASSWORD_WITH_NAME),
      gateway.requestPasswordReset({ email: "someone@example.com" }),
      gateway.resetPassword("token", NEW_PASSWORD),
      gateway.updateProfile({ name: "Someone", email: "someone@example.com" }),
      gateway.changePassword(CHANGE_PASSWORD),
      gateway.startTwoFactorSetup(),
      gateway.confirmTwoFactorSetup({ code: "000000" }),
      gateway.disableTwoFactor({ code: "000000" }),
      gateway.regenerateBackupCodes(),
      gateway.addPasskey(),
      gateway.removePasskey("passkey"),
      gateway.signOutEverywhere(),
      gateway.deleteAccount({ password: PASSWORD }),
    ];

    const isNotConnected = await Promise.all(
      commands.map(async (command): Promise<boolean> =>
        command.then(
          (): boolean => false,
          (error: Error): boolean => error instanceof AuthNotConnectedError,
        ),
      ),
    );

    expect(isNotConnected).toEqual(commands.map((): boolean => true));
  });

  it("signs out without complaint, since nobody is signed in", async () => {
    await expect(createUnconnectedAuthGateway().signOut()).resolves.toBeUndefined();
  });

  it("makes each form say that sign-in is not connected yet", async () => {
    const gateway = createUnconnectedAuthGateway();
    const notConnected = { kind: "error", message: AUTH_MESSAGES.notConnected };

    expect(await signIn(gateway, { email: "someone@example.com", password: PASSWORD })).toEqual(notConnected);
    expect(await signInWithProvider(gateway, "github")).toEqual(notConnected);
    expect(await register(gateway, REGISTER)).toEqual(notConnected);
    expect(await requestPasswordReset(gateway, { email: "someone@example.com" })).toEqual(notConnected);
    expect(await changePassword(gateway, CHANGE_PASSWORD)).toEqual(notConnected);
  });
});

describe("AuthNotConnectedError", () => {
  it("is a server that cannot be reached, named for what it is", () => {
    const error = new AuthNotConnectedError();

    expect(error).toBeInstanceOf(AuthUnavailableError);
    expect(error.name).toBe("AuthNotConnectedError");
    expect(error.message).toBe("No sign-in service is connected");
  });
});

describe("unavailableMessage", () => {
  it("says sign-in is not connected yet only when that is the reason", () => {
    expect(AUTH_MESSAGES.notConnected).toBe("Sign-in is not connected yet.");
    expect(unavailableMessage(new AuthNotConnectedError())).toBe(AUTH_MESSAGES.notConnected);
    expect(unavailableMessage(new AuthUnavailableError())).toBe(AUTH_MESSAGES.unavailable);
  });
});
