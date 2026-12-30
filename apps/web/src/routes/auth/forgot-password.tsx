import type { AuthStep } from "@repo/auth";
import { ForgotPasswordForm } from "@repo/auth/web/forgot-password-form";
import type { Email } from "@repo/contracts";
import { routeHead } from "@repo/seo";
import { createFileRoute } from "@tanstack/react-router";
import { KeyRoundIcon } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";

import { useRecoveryCommands } from "../../features/auth/application/auth-commands";
import { useFollowStep, whenEmailSent } from "../../features/auth/application/auth-steps";
import type { DemoGuide } from "../../features/auth/application/demo";
import { AuthHeading, BackToSignIn } from "../../features/auth/auth-page";
import { EmailDemoNote } from "../../features/auth/demo-notes";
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
  readonly email: Email;
  readonly message: string;
  readonly resend: () => Promise<AuthStep>;
}

/** Asking for a link to reset the password; the page then says it is on its way, whether or not the address has an account. */
function ForgotPassword(): ReactElement {
  const { returnTo } = Route.useSearch();
  const demo = Route.useRouteContext({ select: (context): DemoGuide | undefined => context.demo });
  const commands = useRecoveryCommands();
  const followStep = useFollowStep(useAuthNavigator(), returnTo);
  const [sent, setSent] = useState<Sent | null>(null);
  const onNextStep = useMemo(
    () =>
      whenEmailSent(({ email, message }): void => {
        setSent({ email, message, resend: (): Promise<AuthStep> => commands.requestPasswordReset({ email }) });
      }, followStep),
    [commands, followStep],
  );

  if (sent !== null) {
    return (
      <EmailSent
        message={sent.message}
        resend={sent.resend}
        onNextStep={onNextStep}
        returnTo={returnTo}
        focusOnMount
        note={<EmailDemoNote demo={demo} purpose="resetPassword" email={sent.email} />}
      />
    );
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
