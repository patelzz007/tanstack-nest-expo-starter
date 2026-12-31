import type { AuthStep } from "@repo/auth";
import { type ResetPasswordActions, ResetPasswordForm } from "@repo/auth/web/reset-password-form";
import type { ResetPasswordInput } from "@repo/contracts";
import { buttonVariants } from "@repo/ui/components/button";
import { Link } from "@tanstack/react-router";
import { KeyIcon } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";

import { useRecoveryCommands } from "./application/auth-commands";
import { whenLinkExpired } from "./application/auth-steps";
import { AuthHeading, BackToSignIn } from "./components/auth-frame";
import { LinkExpired } from "./components/email-pages";
import { useFollowStep } from "./hooks/use-follow-step";

/** What the page says for an address that lost its token, as a link cut short in an email app does. */
const INCOMPLETE_LINK = "This link is not complete. Open it from the email again, or ask for a new one.";

export interface ResetPasswordScreenProps {
  /** The token of the emailed link, or none when the address lost it. */
  readonly token: string | undefined;
  /** The page to go on to once signed in, as the route's search gave it. */
  readonly returnTo: string | undefined;
}

/** "Send a new reset link", for a link that no longer works: a link, since it leads to another page. */
function AskAgain({ returnTo }: { readonly returnTo: string | undefined }): ReactElement {
  return (
    <Link
      to="/auth/forgot-password"
      search={{ returnTo }}
      className={buttonVariants({ variant: "outline", size: "lg", className: "w-full bg-card" })}
    >
      Send a new reset link
    </Link>
  );
}

/** Choosing a new password from the emailed link; then signing in with it. */
export function ResetPasswordScreen({ token, returnTo }: ResetPasswordScreenProps): ReactElement {
  const [expired, setExpired] = useState<string | null>(null);

  if (token === undefined || expired !== null) {
    return (
      <LinkExpired message={expired ?? INCOMPLETE_LINK} returnTo={returnTo}>
        <AskAgain returnTo={returnTo} />
      </LinkExpired>
    );
  }

  return <NewPassword token={token} returnTo={returnTo} onExpired={setExpired} />;
}

/** The form, with the link's token bound into its command. */
function NewPassword({
  token,
  returnTo,
  onExpired,
}: {
  readonly token: string;
  readonly returnTo: string | undefined;
  readonly onExpired: (message: string) => void;
}): ReactElement {
  const commands = useRecoveryCommands();
  const followStep = useFollowStep(returnTo);
  const onNextStep = useMemo(() => whenLinkExpired(onExpired, followStep), [followStep, onExpired]);
  const actions = useMemo(
    (): ResetPasswordActions => ({
      resetPassword: (input: ResetPasswordInput): Promise<AuthStep> => commands.resetPassword(token, input),
    }),
    [commands, token],
  );

  return (
    <>
      <AuthHeading
        title="Choose a new password"
        description="You will be signed out on your other devices."
        icon={<KeyIcon className="text-info" />}
      />
      <ResetPasswordForm actions={actions} onNextStep={onNextStep} />
      <BackToSignIn returnTo={returnTo} />
    </>
  );
}
