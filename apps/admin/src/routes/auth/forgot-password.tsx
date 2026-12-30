import { CheckEmailPanel } from "@repo/auth/web/check-email-panel";
import { ForgotPasswordForm } from "@repo/auth/web/forgot-password-form";
import { routeHead } from "@repo/seo";
import { createFileRoute } from "@tanstack/react-router";
import { KeyRoundIcon, MailIcon } from "lucide-react";
import type { ReactElement } from "react";

import { useForgotPasswordCommands } from "../../features/auth/application/auth-commands";
import { AUTH_PAGES, type AuthStep, passwordResetSentMessage, useFollowStep } from "../../features/auth/application/auth-steps";
import { ForgotPasswordSearchSchema } from "../../features/auth/auth-search";
import { AuthHeading, BackToSignIn } from "../../features/auth/auth-shell";
import { EmailDemoNote } from "../../features/auth/demo-notes";
import { requireNoAdmin } from "../../features/auth/guards";
import { useAuthNavigator } from "../../features/auth/use-auth-navigator";
import { forgotPasswordPage } from "../../lib/pages";
import { SITE } from "../../lib/site";

export const Route = createFileRoute("/auth/forgot-password")({
  validateSearch: ForgotPasswordSearchSchema,
  beforeLoad: requireNoAdmin,
  head: () => routeHead(SITE, forgotPasswordPage()),
  component: ForgotPassword,
});

/**
 * Asking for a link to reset the password, then being told to check the inbox, with a way to send it again. The address
 * the link went to is in the page's own address, so a reload still shows it.
 */
function ForgotPassword(): ReactElement {
  const { email, returnTo } = Route.useSearch();
  const { demo } = Route.useRouteContext();
  const commands = useForgotPasswordCommands();
  const followStep = useFollowStep(useAuthNavigator(), returnTo, AUTH_PAGES.forgotPassword);

  if (email === undefined) {
    return (
      <>
        <AuthHeading
          icon={<KeyRoundIcon className="text-warning" />}
          title="Forgot your password?"
          description="Enter your email and we will send you a reset link."
        />
        <ForgotPasswordForm actions={commands} onNextStep={followStep} />
        <BackToSignIn returnTo={returnTo} />
      </>
    );
  }

  return (
    <>
      <AuthHeading
        icon={<MailIcon className="text-info" />}
        title="Check your email"
        description={passwordResetSentMessage(email)}
      />
      <CheckEmailPanel
        actions={{ resend: (): Promise<AuthStep> => commands.requestPasswordReset({ email }) }}
        onNextStep={followStep}
      />
      <BackToSignIn returnTo={returnTo} />
      <EmailDemoNote demo={demo} purpose="resetPassword" email={email} />
    </>
  );
}
