import { AcceptInviteForm } from "@repo/auth/web/accept-invite-form";
import type { Invite } from "@repo/contracts";
import { routeHead } from "@repo/seo";
import { buttonVariants } from "@repo/ui/components/button";
import { createFileRoute, Link } from "@tanstack/react-router";
import { MailOpenIcon, MailXIcon } from "lucide-react";
import { type ReactElement, useState } from "react";

import { useAcceptInviteCommands } from "../../features/auth/application/auth-commands";
import { loadInvite } from "../../features/auth/application/auth-queries";
import { inviteExpiredMessage, unlessExpired, useFollowStep } from "../../features/auth/application/auth-steps";
import { TokenSearchSchema } from "../../features/auth/auth-search";
import { AuthHeading, BackToSignIn } from "../../features/auth/auth-shell";
import { useAuthNavigator } from "../../features/auth/use-auth-navigator";
import { acceptInvitePage, withoutReferrer } from "../../lib/pages";
import { SITE } from "../../lib/site";

export const Route = createFileRoute("/auth/accept-invite")({
  validateSearch: TokenSearchSchema,
  loaderDeps: ({ search }) => ({ token: search.token }),
  // Read on the server too, so that the page arrives saying whose invitation it is, or that it has expired.
  loader: loadInvite,
  // The address carries the invitation's token, which no other site should see.
  head: () => withoutReferrer(routeHead(SITE, acceptInvitePage())),
  component: AcceptInvite,
});

/**
 * Joining the admin app from an emailed invitation: the address it went to, then a name and a password. Anyone may open
 * it, signed in or not, since the invitation is what lets them in.
 */
function AcceptInvite(): ReactElement {
  const visit = Route.useLoaderData();

  return visit.kind === "open" ? (
    <Invitation invite={visit.invite} token={visit.token} />
  ) : (
    <InviteExpired message={inviteExpiredMessage()} />
  );
}

/** The form for an invitation that is still open. */
function Invitation({ invite, token }: { readonly invite: Invite; readonly token: string }): ReactElement {
  const { returnTo } = Route.useSearch();
  const commands = useAcceptInviteCommands(token);
  const followStep = useFollowStep(useAuthNavigator(), returnTo);
  const [expired, setExpired] = useState<string | null>(null);

  if (expired !== null) return <InviteExpired message={expired} />;

  return (
    <>
      <AuthHeading
        icon={<MailOpenIcon className="text-success" />}
        title="Accept your invitation"
        description={`${invite.invitedBy} invited you to the admin app. Choose your name and a password to join.`}
      />
      <AcceptInviteForm actions={commands} onNextStep={unlessExpired(setExpired, followStep)} email={invite.email} />
      <BackToSignIn returnTo={returnTo} />
    </>
  );
}

/** An invitation that no longer works, and who can send a new one; sign-in still leads back to the page asked for. */
function InviteExpired({ message }: { readonly message: string }): ReactElement {
  const { returnTo } = Route.useSearch();

  return (
    <>
      <AuthHeading icon={<MailXIcon className="text-warning" />} title="This invitation has expired" description={message} />
      <Link to="/auth/login" search={{ returnTo }} className={buttonVariants({ size: "lg" })}>
        Go to sign in
      </Link>
    </>
  );
}
