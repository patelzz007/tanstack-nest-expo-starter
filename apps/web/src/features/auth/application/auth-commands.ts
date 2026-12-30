// The commands of the auth feature: what its screens can ask for. Each runs a shared command of @repo/auth against the
// gateway the router built, and answers with the next step; none navigates, which the routes do with the step (see
// auth-steps.ts). Screens call these and never the gateway.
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
import { useAuthGateway } from "@repo/auth/react";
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

/** What the sign-in page can do. */
export interface SignInCommands {
  readonly signIn: (input: SignInInput) => Promise<AuthStep>;
  readonly requestMagicLink: (input: MagicLinkInput) => Promise<AuthStep>;
  readonly signInWithPasskey: () => Promise<AuthStep>;
  readonly signInWithProvider: (provider: AuthProvider) => Promise<AuthStep>;
}

/** What the register page can do. */
export interface RegisterCommands {
  readonly register: (input: RegisterInput) => Promise<AuthStep>;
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

/** The register commands. The object stays the same while the gateway does. */
export function useRegisterCommands(): RegisterCommands {
  const gateway = useAuthGateway();

  return useMemo(
    (): RegisterCommands => ({
      register: (input: RegisterInput): Promise<AuthStep> => register(gateway, input),
      signInWithProvider: (provider: AuthProvider): Promise<AuthStep> => signInWithProvider(gateway, provider),
    }),
    [gateway],
  );
}

/** What the forgot-password and reset-password pages can do. */
export interface RecoveryCommands {
  readonly requestPasswordReset: (input: ForgotPasswordInput) => Promise<AuthStep>;
  /** Sets the new password with the token of the emailed link. */
  readonly resetPassword: (token: string, input: ResetPasswordInput) => Promise<AuthStep>;
}

/** What the pages of an emailed link can do: send it again, or open it. */
export interface EmailLinkCommands {
  readonly resendVerification: (email: Email) => Promise<AuthStep>;
  readonly requestMagicLink: (email: Email) => Promise<AuthStep>;
  /** Opens the verification link, which signs in. */
  readonly verifyEmail: (token: string) => Promise<AuthStep>;
  readonly signInWithMagicLink: (token: string) => Promise<AuthStep>;
}

/** The recovery commands. The object stays the same while the gateway does. */
export function useRecoveryCommands(): RecoveryCommands {
  const gateway = useAuthGateway();

  return useMemo(
    (): RecoveryCommands => ({
      requestPasswordReset: (input: ForgotPasswordInput): Promise<AuthStep> => requestPasswordReset(gateway, input),
      resetPassword: (token: string, input: ResetPasswordInput): Promise<AuthStep> => resetPassword(gateway, token, input),
    }),
    [gateway],
  );
}

/** The commands of the emailed links. The object stays the same while the gateway does. */
export function useEmailLinkCommands(): EmailLinkCommands {
  const gateway = useAuthGateway();

  return useMemo(
    (): EmailLinkCommands => ({
      resendVerification: (email: Email): Promise<AuthStep> => resendVerification(gateway, email),
      requestMagicLink: (email: Email): Promise<AuthStep> => requestMagicLink(gateway, { email }),
      verifyEmail: (token: string): Promise<AuthStep> => verifyEmail(gateway, token),
      signInWithMagicLink: (token: string): Promise<AuthStep> => signInWithMagicLink(gateway, token),
    }),
    [gateway],
  );
}

/** What the two-factor page can do, for the sign-in its challenge belongs to. */
export interface TwoFactorCommands {
  readonly verifyTwoFactor: (challenge: string, input: TwoFactorCodeInput) => Promise<AuthStep>;
  readonly redeemBackupCode: (challenge: string, input: BackupCodeInput) => Promise<AuthStep>;
}

/** The two-factor commands. The object stays the same while the gateway does. */
export function useTwoFactorCommands(): TwoFactorCommands {
  const gateway = useAuthGateway();

  return useMemo(
    (): TwoFactorCommands => ({
      verifyTwoFactor: (challenge: string, input: TwoFactorCodeInput): Promise<AuthStep> =>
        verifyTwoFactor(gateway, challenge, input),
      redeemBackupCode: (challenge: string, input: BackupCodeInput): Promise<AuthStep> =>
        redeemBackupCode(gateway, challenge, input),
    }),
    [gateway],
  );
}
