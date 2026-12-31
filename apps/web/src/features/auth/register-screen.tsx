import { RegisterForm } from "@repo/auth/web/register-form";
import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { useRegisterCommands } from "./application/auth-commands";
import { AuthFooterLink, AuthHeading } from "./components/auth-frame";
import { useFollowStep } from "./hooks/use-follow-step";

export interface RegisterScreenProps {
  /** The page to go on to once signed in, as the route's search gave it. */
  readonly returnTo: string | undefined;
}

/** Creating an account, which then asks to verify the email address. */
export function RegisterScreen({ returnTo }: RegisterScreenProps): ReactElement {
  const commands = useRegisterCommands();
  const followStep = useFollowStep(returnTo);

  return (
    <>
      <AuthHeading title="Create your account" description="It takes less than a minute." />
      <RegisterForm
        actions={commands}
        onNextStep={followStep}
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
