// The commands of signing in, registering and recovering an account: what the auth screens can ask for. Each runs the
// shared function of @repo/auth with the app's gateway and gives back the `AuthStep` that says what the screen does
// next; the screen maps it to its navigation. When a step signs the person in, the session is read again first, so
// that the guard of the account screens already sees it when the screen moves on, and the account counts as unlocked,
// because the person has just proved who they are.
import {
  type AuthStep,
  redeemBackupCode,
  register,
  requestMagicLink,
  requestPasswordReset,
  resendVerification,
  resetPassword,
  signIn,
  signInWithMagicLink,
  signInWithPasskey,
  signInWithProvider,
  verifyEmail,
  verifyTwoFactor,
} from "@repo/auth";
import type {
  AuthProvider,
  BackupCodeInput,
  Email,
  ForgotPasswordInput,
  MagicLinkInput,
  RegisterInput,
  ResetPasswordInput,
  SignInInput,
  TwoFactorCodeInput,
} from "@repo/contracts";
import { useMemo } from "react";

import { useAuthRuntime } from "./auth-runtime-provider";

export type { AuthField, AuthStep } from "@repo/auth";

/** The commands of the screens under /auth. None throws for an expected failure; it is an `error` step. */
export interface SignInCommands {
  signIn(input: SignInInput): Promise<AuthStep>;
  /** `challenge` is the one the `twoFactor` step carried. */
  verifyTwoFactor(challenge: string, input: TwoFactorCodeInput): Promise<AuthStep>;
  redeemBackupCode(challenge: string, input: BackupCodeInput): Promise<AuthStep>;
  signInWithPasskey(): Promise<AuthStep>;
  signInWithProvider(provider: AuthProvider): Promise<AuthStep>;
  requestMagicLink(input: MagicLinkInput): Promise<AuthStep>;
  /** `token` comes from the link's `token` search parameter. */
  signInWithMagicLink(token: string): Promise<AuthStep>;
  register(input: RegisterInput): Promise<AuthStep>;
  verifyEmail(token: string): Promise<AuthStep>;
  resendVerification(email: Email): Promise<AuthStep>;
  requestPasswordReset(input: ForgotPasswordInput): Promise<AuthStep>;
  resetPassword(token: string, input: ResetPasswordInput): Promise<AuthStep>;
}

/** The commands, bound to the app's gateway. The object stays the same between renders. */
export function useSignInCommands(): SignInCommands {
  const { gateway, session, unlock } = useAuthRuntime();

  return useMemo((): SignInCommands => {
    /** Reads the session again when the step signed the person in, then hands the step on. */
    const settle = async (step: Promise<AuthStep>): Promise<AuthStep> => {
      const next = await step;
      if (next.kind !== "go") return next;
      unlock.markUnlocked();
      await session.refresh();
      return next;
    };

    return {
      signIn: async (input): Promise<AuthStep> => settle(signIn(gateway, input)),
      verifyTwoFactor: async (challenge, input): Promise<AuthStep> => settle(verifyTwoFactor(gateway, challenge, input)),
      redeemBackupCode: async (challenge, input): Promise<AuthStep> => settle(redeemBackupCode(gateway, challenge, input)),
      signInWithPasskey: async (): Promise<AuthStep> => settle(signInWithPasskey(gateway)),
      signInWithProvider: async (provider): Promise<AuthStep> => settle(signInWithProvider(gateway, provider)),
      requestMagicLink: async (input): Promise<AuthStep> => settle(requestMagicLink(gateway, input)),
      signInWithMagicLink: async (token): Promise<AuthStep> => settle(signInWithMagicLink(gateway, token)),
      register: async (input): Promise<AuthStep> => settle(register(gateway, input)),
      verifyEmail: async (token): Promise<AuthStep> => settle(verifyEmail(gateway, token)),
      resendVerification: async (email): Promise<AuthStep> => settle(resendVerification(gateway, email)),
      requestPasswordReset: async (input): Promise<AuthStep> => settle(requestPasswordReset(gateway, input)),
      resetPassword: async (token, input): Promise<AuthStep> => settle(resetPassword(gateway, token, input)),
    };
  }, [gateway, session, unlock]);
}
