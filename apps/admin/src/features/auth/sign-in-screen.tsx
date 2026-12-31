import { SignInForm } from "@repo/auth/web/sign-in-form";
import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { useSignInCommands } from "./application/auth-commands";
import { AUTH_PAGES } from "./application/auth-steps";
import { AuthHeading } from "./components/auth-shell";
import { useAuthNotice, useFollowStep } from "./hooks/use-follow-step";

export interface SignInScreenProps {
  /** The page to go on to once signed in, as the route's search gave it: a safe path of this site, or none. */
  readonly returnTo: string | undefined;
}

/**
 * Signing in to the admin app with a password, an emailed link, a passkey or a provider; then on to the page the admin
 * came for. There is no link to register: admins are invited.
 */
export function SignInScreen({ returnTo }: SignInScreenProps): ReactElement {
  const commands = useSignInCommands();
  const followStep = useFollowStep(returnTo, AUTH_PAGES.magicLink);
  const notice = useAuthNotice();

  return (
    <>
      <AuthHeading title="Sign in to admin" description="Use the account you were invited with." />
      <SignInForm
        actions={commands}
        onNextStep={followStep}
        forgotPassword={
          <Link
            to="/auth/forgot-password"
            search={{ returnTo }}
            className="text-sm font-medium text-link underline-offset-4 hover:underline"
          >
            Forgot password?
          </Link>
        }
        {...(notice === undefined ? {} : { notice })}
      />
    </>
  );
}
