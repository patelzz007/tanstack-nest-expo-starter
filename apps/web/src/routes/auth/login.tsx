import { SignInForm } from "@repo/auth/web/sign-in-form";
import { routeHead } from "@repo/seo";
import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { useSignInCommands } from "../../features/auth/application/auth-commands";
import { AUTH_PAGES, useFollowStep } from "../../features/auth/application/auth-steps";
import type { DemoGuide } from "../../features/auth/application/demo";
import { AuthFooterLink, AuthHeading } from "../../features/auth/auth-page";
import { SignInDemoNote } from "../../features/auth/demo-notes";
import { requireSignedOut } from "../../features/auth/route-guards";
import { useAuthNavigator, useAuthNotice } from "../../features/auth/use-auth-navigator";
import { signInPage } from "../../lib/pages";
import { SITE } from "../../lib/site";

export const Route = createFileRoute("/auth/login")({
  beforeLoad: requireSignedOut,
  head: () => routeHead(SITE, signInPage()),
  component: SignIn,
});

/** Signing in with a password, an emailed link, a passkey or a provider; then on to the page the visitor came for. */
function SignIn(): ReactElement {
  const { returnTo } = Route.useSearch();
  const demo = Route.useRouteContext({ select: (context): DemoGuide | undefined => context.demo });
  const commands = useSignInCommands();
  const followStep = useFollowStep(useAuthNavigator(), returnTo, AUTH_PAGES.magicLink);
  const notice = useAuthNotice();

  return (
    <>
      <AuthHeading title="Sign in" description="Welcome back. Sign in to continue." />
      <SignInForm
        actions={commands}
        onNextStep={followStep}
        forgotPassword={
          <Link
            to="/auth/forgot-password"
            search={{ returnTo }}
            className="text-sm font-medium underline-offset-4 hover:underline"
          >
            Forgot password?
          </Link>
        }
        {...(notice === undefined ? {} : { notice })}
      />
      <AuthFooterLink prompt="New here?">
        <Link to="/auth/register" search={{ returnTo }}>
          Create an account
        </Link>
      </AuthFooterLink>
      <SignInDemoNote demo={demo} />
    </>
  );
}
