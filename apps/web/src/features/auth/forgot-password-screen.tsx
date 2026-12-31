import type { AuthStep } from "@repo/auth";
import { ForgotPasswordForm } from "@repo/auth/web/forgot-password-form";
import { KeyRoundIcon } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";

import { useRecoveryCommands } from "./application/auth-commands";
import { whenEmailSent } from "./application/auth-steps";
import { AuthHeading, BackToSignIn } from "./components/auth-frame";
import { EmailSent } from "./components/email-pages";
import { useFollowStep } from "./hooks/use-follow-step";

/** What was sent, once the form is done, and how to send it again to the same address. */
interface Sent {
  readonly message: string;
  readonly resend: () => Promise<AuthStep>;
}

export interface ForgotPasswordScreenProps {
  /** The page to go on to once signed in, as the route's search gave it. */
  readonly returnTo: string | undefined;
}

/** Asking for a link to reset the password; the page then says it is on its way, whether or not the address has an account. */
export function ForgotPasswordScreen({ returnTo }: ForgotPasswordScreenProps): ReactElement {
  const commands = useRecoveryCommands();
  const followStep = useFollowStep(returnTo);
  const [sent, setSent] = useState<Sent | null>(null);
  const onNextStep = useMemo(
    () =>
      whenEmailSent(({ email, message }): void => {
        setSent({ message, resend: (): Promise<AuthStep> => commands.requestPasswordReset({ email }) });
      }, followStep),
    [commands, followStep],
  );

  if (sent !== null) {
    return <EmailSent message={sent.message} resend={sent.resend} onNextStep={onNextStep} returnTo={returnTo} />;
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
