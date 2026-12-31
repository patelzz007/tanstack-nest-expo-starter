import { ResetPasswordForm } from "@repo/auth/web/reset-password-form";
import { buttonVariants } from "@repo/ui/components/button";
import { Link } from "@tanstack/react-router";
import { KeyRoundIcon, LinkIcon } from "lucide-react";
import { type ReactElement, useState } from "react";

import { useResetPasswordCommands } from "./application/auth-commands";
import { linkExpiredMessage, unlessExpired } from "./application/auth-steps";
import { AuthHeading, BackToSignIn } from "./components/auth-shell";
import { useFollowStep } from "./hooks/use-follow-step";

export interface ResetPasswordScreenProps {
  /** The token of the emailed link, as the route's search gave it; without one the link counts as expired. */
  readonly token: string | undefined;
  /** The page to go on to once signed in, as the route's search gave it. */
  readonly returnTo: string | undefined;
}

/**
 * Choosing a new password from the emailed link, then signing in with it. Anyone may open the link, signed in or not:
 * it is the email's owner who asked for it.
 */
export function ResetPasswordScreen({ token, returnTo }: ResetPasswordScreenProps): ReactElement {
  return token === undefined ? (
    <LinkExpired message={linkExpiredMessage()} returnTo={returnTo} />
  ) : (
    <NewPassword token={token} returnTo={returnTo} />
  );
}

/** The form, for a link with a token. */
function NewPassword({ token, returnTo }: { readonly token: string; readonly returnTo: string | undefined }): ReactElement {
  const commands = useResetPasswordCommands(token);
  const followStep = useFollowStep(returnTo);
  const [expired, setExpired] = useState<string | null>(null);

  if (expired !== null) return <LinkExpired message={expired} returnTo={returnTo} />;

  return (
    <>
      <AuthHeading
        icon={<KeyRoundIcon className="text-info" />}
        title="Choose a new password"
        description="You will be signed out on your other devices."
      />
      <ResetPasswordForm actions={commands} onNextStep={unlessExpired(setExpired, followStep)} />
      <BackToSignIn returnTo={returnTo} />
    </>
  );
}

/** A link that no longer works, with the way to a new one. */
function LinkExpired({ message, returnTo }: { readonly message: string; readonly returnTo: string | undefined }): ReactElement {
  return (
    <>
      <AuthHeading icon={<LinkIcon className="text-warning" />} title="This link has expired" description={message} />
      <Link to="/auth/forgot-password" search={{ returnTo }} className={buttonVariants({ size: "lg" })}>
        Send a new link
      </Link>
      <BackToSignIn returnTo={returnTo} />
    </>
  );
}
