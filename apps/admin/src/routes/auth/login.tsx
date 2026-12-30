import { SignInForm } from "@repo/auth/web/sign-in-form";
import { routeHead } from "@repo/seo";
import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { useSignInCommands } from "../../features/auth/application/auth-commands";
import { AUTH_PAGES, useFollowStep } from "../../features/auth/application/auth-steps";
import { AuthSearchSchema } from "../../features/auth/auth-search";
import { AuthHeading } from "../../features/auth/auth-shell";
import { SignInDemoNote } from "../../features/auth/demo-notes";
import { requireNoAdmin } from "../../features/auth/guards";
import { useAuthNavigator, useAuthNotice } from "../../features/auth/use-auth-navigator";
import { signInPage } from "../../lib/pages";
import { SITE } from "../../lib/site";

export const Route = createFileRoute("/auth/login")({
  validateSearch: AuthSearchSchema,
  beforeLoad: requireNoAdmin,
  head: () => routeHead(SITE, signInPage()),
  component: SignIn,
});

/**
 * Signing in to the admin app with a password, an emailed link, a passkey or a provider; then on to the page the admin
 * came for. There is no link to register: admins are invited.
 */
function SignIn(): ReactElement {
  const { returnTo } = Route.useSearch();
  const { demo } = Route.useRouteContext();
  const commands = useSignInCommands();
  const followStep = useFollowStep(useAuthNavigator(), returnTo, AUTH_PAGES.magicLink);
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
      <SignInDemoNote demo={demo} />
    </>
  );
}
