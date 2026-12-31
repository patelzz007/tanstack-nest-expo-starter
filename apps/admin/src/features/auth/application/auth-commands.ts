// The commands of the auth feature: what its screens can ask for. Each runs a shared command of @repo/auth against the
// gateway the router built, and answers with the next step; none navigates, which the screens do with the step (see
// auth-steps.ts and hooks/use-follow-step.ts). Screens call these and never the gateway.
import {
  acceptInvite,
  type AuthStep,
  redeemBackupCode,
  requestMagicLink,
  requestPasswordReset,
  resetPassword,
  signIn,
  signInWithMagicLink,
  signInWithPasskey,
  signInWithProvider,
  signOut,
  verifyTwoFactor,
} from "@repo/auth";
import { useAuthGateway } from "@repo/auth/react";
import type {
  AcceptInviteInput,
  AuthProvider,
  BackupCodeInput,
  ForgotPasswordInput,
  MagicLinkInput,
  ResetPasswordInput,
  SignInInput,
  TwoFactorCodeInput,
} from "@repo/contracts";
import { useMemo, useState } from "react";

import { type AuthPlace, signInAgain } from "./auth-steps";

/** What the sign-in page can do. */
export interface SignInCommands {
  readonly signIn: (input: SignInInput) => Promise<AuthStep>;
  readonly requestMagicLink: (input: MagicLinkInput) => Promise<AuthStep>;
  readonly signInWithPasskey: () => Promise<AuthStep>;
  readonly signInWithProvider: (provider: AuthProvider) => Promise<AuthStep>;
}

/** The sign-in commands. The object stays the same while the gateway does. */
export function useSignInCommands(): SignInCommands {
  const gateway = useAuthGateway();

  return useMemo(
    (): SignInCommands => ({
      signIn: (input: SignInInput): Promise<AuthStep> => signIn(gateway, input),
      requestMagicLink: (input: MagicLinkInput): Promise<AuthStep> => requestMagicLink(gateway, input),
      signInWithPasskey: (): Promise<AuthStep> => signInWithPasskey(gateway),
      signInWithProvider: (provider: AuthProvider): Promise<AuthStep> => signInWithProvider(gateway, provider),
    }),
    [gateway],
  );
}

/** What the two-factor page can do with the challenge it was given. */
export interface TwoFactorCommands {
  readonly verifyTwoFactor: (input: TwoFactorCodeInput) => Promise<AuthStep>;
  readonly redeemBackupCode: (input: BackupCodeInput) => Promise<AuthStep>;
}

/** The two-factor commands for `challenge`. */
export function useTwoFactorCommands(challenge: string): TwoFactorCommands {
  const gateway = useAuthGateway();

  return useMemo(
    (): TwoFactorCommands => ({
      verifyTwoFactor: (input: TwoFactorCodeInput): Promise<AuthStep> => verifyTwoFactor(gateway, challenge, input),
      redeemBackupCode: (input: BackupCodeInput): Promise<AuthStep> => redeemBackupCode(gateway, challenge, input),
    }),
    [gateway, challenge],
  );
}

/** What the forgot-password page can do. */
export interface ForgotPasswordCommands {
  readonly requestPasswordReset: (input: ForgotPasswordInput) => Promise<AuthStep>;
}

/** The forgot-password commands. */
export function useForgotPasswordCommands(): ForgotPasswordCommands {
  const gateway = useAuthGateway();

  return useMemo(
    (): ForgotPasswordCommands => ({
      requestPasswordReset: (input: ForgotPasswordInput): Promise<AuthStep> => requestPasswordReset(gateway, input),
    }),
    [gateway],
  );
}

/** What the reset-password page can do with the token of its link. */
export interface ResetPasswordCommands {
  readonly resetPassword: (input: ResetPasswordInput) => Promise<AuthStep>;
}

/** The reset-password commands for `token`. */
export function useResetPasswordCommands(token: string): ResetPasswordCommands {
  const gateway = useAuthGateway();

  return useMemo(
    (): ResetPasswordCommands => ({
      resetPassword: (input: ResetPasswordInput): Promise<AuthStep> => resetPassword(gateway, token, input),
    }),
    [gateway, token],
  );
}

/** What the magic-link page can do: open the link it was given, or send one again. */
export interface MagicLinkCommands {
  readonly open: (token: string) => Promise<AuthStep>;
  readonly resend: (email: string) => Promise<AuthStep>;
}

/** The magic-link commands. */
export function useMagicLinkCommands(): MagicLinkCommands {
  const gateway = useAuthGateway();

  return useMemo(
    (): MagicLinkCommands => ({
      open: (token: string): Promise<AuthStep> => signInWithMagicLink(gateway, token),
      resend: (email: string): Promise<AuthStep> => requestMagicLink(gateway, { email }),
    }),
    [gateway],
  );
}

/** What the accept-invitation page can do with the token of its invitation. */
export interface AcceptInviteCommands {
  readonly acceptInvite: (input: AcceptInviteInput) => Promise<AuthStep>;
}

/** The accept-invitation commands for `token`. */
export function useAcceptInviteCommands(token: string): AcceptInviteCommands {
  const gateway = useAuthGateway();

  return useMemo(
    (): AcceptInviteCommands => ({
      acceptInvite: (input: AcceptInviteInput): Promise<AuthStep> => acceptInvite(gateway, token, input),
    }),
    [gateway, token],
  );
}

/** Signing out, ready for a button. */
export interface SignOutHandle {
  /** Signs out, then goes to the sign-in page. A failure stays on the page, as `error`. */
  readonly signOut: () => Promise<void>;
  readonly isPending: boolean;
  /** Why the last attempt failed, for the screen to show; `undefined` before one fails. */
  readonly error: string | undefined;
}

/**
 * Signs out of this browser and goes to sign in through `goTo`, which the screen fills with the router, with `returnTo`
 * kept so that another account can pick up where this one was refused, and a notice that says it worked.
 */
export function useSignOut(returnTo: string | undefined, goTo: (place: AuthPlace) => void): SignOutHandle {
  const gateway = useAuthGateway();
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);

  /** Runs the command once; a second press while it runs does nothing. */
  const run = async (): Promise<void> => {
    if (isPending) return;
    setIsPending(true);
    setError(undefined);
    const result = await signOut(gateway);
    if (result.kind === "error") {
      setError(result.message);
      setIsPending(false);
      return;
    }
    goTo(signInAgain(result.message, returnTo));
  };

  return { signOut: run, isPending, error };
}
