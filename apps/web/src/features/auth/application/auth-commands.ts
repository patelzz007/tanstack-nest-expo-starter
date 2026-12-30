// The commands of the auth feature: what its screens can ask for. Each runs a shared command of @repo/auth against the
// gateway the router built, and answers with the next step; none navigates, which the routes do with the step (see
// auth-steps.ts). Screens call these and never the gateway.
import { type AuthStep, register, requestMagicLink, signIn, signInWithPasskey, signInWithProvider } from "@repo/auth";
import { useAuthGateway } from "@repo/auth/react";
import type { AuthProvider, MagicLinkInput, RegisterInput, SignInInput } from "@repo/contracts";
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
