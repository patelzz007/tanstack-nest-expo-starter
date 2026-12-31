import { AcceptInviteForm } from "@repo/auth/web/accept-invite-form";
import type { Invite } from "@repo/contracts";
import { Button, buttonVariants } from "@repo/ui/components/button";
import { Link, useRouter } from "@tanstack/react-router";
import { MailOpenIcon, MailWarningIcon, MailXIcon } from "lucide-react";
import { type ReactElement, useState } from "react";

import { useAcceptInviteCommands } from "./application/auth-commands";
import type { InviteVisit } from "./application/auth-queries";
import { inviteExpiredMessage, unlessExpired } from "./application/auth-steps";
import { AuthHeading, BackToSignIn } from "./components/auth-shell";
import { useFollowStep } from "./hooks/use-follow-step";

export interface AcceptInviteScreenProps {
  /** The invitation as the route's loader read it: open, expired, or not to be looked up. */
  readonly visit: InviteVisit;
  /** The page to go on to once signed in, as the route's search gave it. */
  readonly returnTo: string | undefined;
}

/**
 * Joining the admin app from an emailed invitation: the address it went to, then a name and a password. Anyone may open
 * it, signed in or not, since the invitation is what lets them in.
 */
export function AcceptInviteScreen({ visit, returnTo }: AcceptInviteScreenProps): ReactElement {
  switch (visit.kind) {
    case "open":
      return <Invitation invite={visit.invite} token={visit.token} returnTo={returnTo} />;
    case "expired":
      return <InviteExpired message={inviteExpiredMessage()} returnTo={returnTo} />;
    case "unavailable":
      return <InviteUnavailable message={visit.message} />;
  }
}

/** Who sent the invitation, when it says; an invitation that names nobody is not given a sender. */
function invitationFrom(invite: Invite): string {
  return invite.invitedBy === undefined
    ? "You are invited to the admin app."
    : `${invite.invitedBy} invited you to the admin app.`;
}

/** The form for an invitation that is still open. */
function Invitation({
  invite,
  token,
  returnTo,
}: {
  readonly invite: Invite;
  readonly token: string;
  readonly returnTo: string | undefined;
}): ReactElement {
  const commands = useAcceptInviteCommands(token);
  const followStep = useFollowStep(returnTo);
  const [expired, setExpired] = useState<string | null>(null);

  if (expired !== null) return <InviteExpired message={expired} returnTo={returnTo} />;

  return (
    <>
      <AuthHeading
        icon={<MailOpenIcon className="text-success" />}
        title="Accept your invitation"
        description={`${invitationFrom(invite)} Choose your name and a password to join.`}
      />
      <AcceptInviteForm actions={commands} onNextStep={unlessExpired(setExpired, followStep)} email={invite.email} />
      <BackToSignIn returnTo={returnTo} />
    </>
  );
}

/** An invitation that no longer works, and who can send a new one; sign-in still leads back to the page asked for. */
function InviteExpired({ message, returnTo }: { readonly message: string; readonly returnTo: string | undefined }): ReactElement {
  return (
    <>
      <AuthHeading icon={<MailXIcon className="text-warning" />} title="This invitation has expired" description={message} />
      <Link to="/auth/login" search={{ returnTo }} className={buttonVariants({ size: "lg" })}>
        Go to sign in
      </Link>
    </>
  );
}

/** An invitation that could not be looked up, because the server could not be reached: why, and a way to try again. */
function InviteUnavailable({ message }: { readonly message: string }): ReactElement {
  const router = useRouter();

  return (
    <>
      <AuthHeading
        icon={<MailWarningIcon className="text-warning" />}
        title="This invitation could not be opened"
        description={message}
      />
      <Button size="lg" onClick={(): void => void router.invalidate()}>
        Try again
      </Button>
    </>
  );
}
