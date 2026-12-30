import type { AuthStep } from "@repo/auth";
import { ForgotPasswordForm } from "@repo/auth/web/forgot-password-form";
import { routeHead } from "@repo/seo";
import { createFileRoute } from "@tanstack/react-router";
import { KeyRoundIcon } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";

import { useRecoveryCommands } from "../../features/auth/application/auth-commands";
import { useFollowStep, whenEmailSent } from "../../features/auth/application/auth-steps";
import { AuthHeading, BackToSignIn } from "../../features/auth/auth-page";
import { EmailSent } from "../../features/auth/email-pages";
import { requireSignedOut } from "../../features/auth/route-guards";
import { useAuthNavigator } from "../../features/auth/use-auth-navigator";
import { authPage } from "../../lib/pages";
import { SITE } from "../../lib/site";

export const Route = createFileRoute("/auth/forgot-password")({
  beforeLoad: requireSignedOut,
  head: () => routeHead(SITE, authPage("/auth/forgot-password", "Forgot your password?")),
  component: ForgotPassword,
});

/** What was sent, once the form is done, and how to send it again to the same address. */
interface Sent {
  readonly message: string;
  readonly resend: () => Promise<AuthStep>;
}

/** Asking for a link to reset the password; the page then says it is on its way, whether or not the address has an account. */
function ForgotPassword(): ReactElement {
  const { returnTo } = Route.useSearch();
  const commands = useRecoveryCommands();
  const followStep = useFollowStep(useAuthNavigator(), returnTo);
  const [sent, setSent] = useState<Sent | null>(null);
  const onNextStep = useMemo(
    () =>
      whenEmailSent(({ email, message }): void => {
        setSent({ message, resend: (): Promise<AuthStep> => commands.requestPasswordReset({ email }) });
      }, followStep),
    [commands, followStep],
  );

  if (sent !== null) {
    return <EmailSent message={sent.message} resend={sent.resend} onNextStep={onNextStep} returnTo={returnTo} focusOnMount />;
  }

  return (
    <>
      <AuthHeading
        title="Forgot your password?"
        description="Enter your email and we will send you a reset link."
        icon={<KeyRoundIcon className="text-warning" />}
      />
      <ForgotPasswordForm actions={commands} onNextStep={onNextStep} />
      <BackToSignIn returnTo={returnTo} />
    </>
  );
}
