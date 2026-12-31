import { CheckEmailPanel } from "@repo/auth/web/check-email-panel";
import { ForgotPasswordForm } from "@repo/auth/web/forgot-password-form";
import { KeyRoundIcon, MailIcon } from "lucide-react";
import type { ReactElement } from "react";

import { useForgotPasswordCommands } from "./application/auth-commands";
import { AUTH_PAGES, type AuthStep, passwordResetSentMessage } from "./application/auth-steps";
import { AuthHeading, BackToSignIn } from "./components/auth-shell";
import { useFollowStep } from "./hooks/use-follow-step";

export interface ForgotPasswordScreenProps {
  /** The address a reset link was just sent to, once one was, as the route's search gave it. */
  readonly email: string | undefined;
  /** The page to go on to once signed in, as the route's search gave it. */
  readonly returnTo: string | undefined;
}

/**
 * Asking for a link to reset the password, then being told to check the inbox, with a way to send it again. The address
 * the link went to is in the page's own address, so a reload still shows it.
 */
export function ForgotPasswordScreen({ email, returnTo }: ForgotPasswordScreenProps): ReactElement {
  const commands = useForgotPasswordCommands();
  const followStep = useFollowStep(returnTo, AUTH_PAGES.forgotPassword);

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
    </>
  );
}
