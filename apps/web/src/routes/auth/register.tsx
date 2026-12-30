import { RegisterForm } from "@repo/auth/web/register-form";
import { routeHead } from "@repo/seo";
import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { useRegistration } from "../../features/auth/application/registration";
import { AuthFooterLink, AuthHeading } from "../../features/auth/auth-page";
import { requireSignedOut } from "../../features/auth/route-guards";
import { useAuthNavigator } from "../../features/auth/use-auth-navigator";
import { registerPage } from "../../lib/pages";
import { SITE } from "../../lib/site";

export const Route = createFileRoute("/auth/register")({
  beforeLoad: requireSignedOut,
  head: () => routeHead(SITE, registerPage()),
  component: Register,
});

/** Creating an account, which then asks to verify the email address. */
function Register(): ReactElement {
  const { returnTo } = Route.useSearch();
  const { actions, onNextStep } = useRegistration(useAuthNavigator(), returnTo);

  return (
    <>
      <AuthHeading title="Create your account" description="It takes less than a minute." />
      <RegisterForm
        actions={actions}
        onNextStep={onNextStep}
        termsLink={<NewTabLink to="/terms">terms</NewTabLink>}
        privacyLink={<NewTabLink to="/privacy">privacy policy</NewTabLink>}
      />
      <AuthFooterLink prompt="Already have an account?">
        <Link to="/auth/login" search={{ returnTo }}>
          Sign in
        </Link>
      </AuthFooterLink>
    </>
  );
}

/** A link from the terms box. It opens a new tab, so that what was typed into the form stays. */
function NewTabLink({ to, children }: { readonly to: "/terms" | "/privacy"; readonly children: string }): ReactElement {
  return (
    <Link to={to} target="_blank" className="font-medium text-foreground underline-offset-4 hover:underline">
      {children} <span className="sr-only">(opens in a new tab)</span>
    </Link>
  );
}
