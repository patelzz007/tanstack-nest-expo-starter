import { CheckEmailPanel } from "@repo/auth/web/check-email-panel";
import { OpenLinkPanel, type OpenLinkSignedIn } from "@repo/auth/web/open-link-panel";
import { buttonVariants } from "@repo/ui/components/button";
import { Link } from "@tanstack/react-router";
import { LinkIcon, MailIcon } from "lucide-react";
import { type ReactElement, useState } from "react";

import { useMagicLinkCommands } from "./application/auth-commands";
import { type AuthStep, magicLinkSentMessage, placeAfterStaying, unlessExpired } from "./application/auth-steps";
import { AuthHeading, BackToSignIn } from "./components/auth-shell";
import { useFollowStep, useGoTo } from "./hooks/use-follow-step";

export interface MagicLinkScreenProps {
  /** The token of the link to open, as the route's search gave it; without one, a link was just sent to `email`. */
  readonly token: string | undefined;
  /** The address a link was just sent to, as the route's search gave it. */
  readonly email: string | undefined;
  /** The page to go on to once signed in, as the route's search gave it. */
  readonly returnTo: string | undefined;
  /** The address of the account signed in already, as the root route read the session; `undefined` when nobody is. */
  readonly signedInAs: string | undefined;
}

/** Opening an emailed sign-in link, or, just after asking for one, being told to check the inbox. */
export function MagicLinkScreen({ token, email = "", returnTo, signedInAs }: MagicLinkScreenProps): ReactElement {
  return token === undefined ? (
    <LinkSent email={email} returnTo={returnTo} />
  ) : (
    <OpenLink token={token} returnTo={returnTo} signedInAs={signedInAs} />
  );
}

interface MagicLinkPartProps {
  readonly returnTo: string | undefined;
}

/** Signs in with the link's token, then goes on; an expired link says so, with the way to a new one. */
function OpenLink({
  token,
  returnTo,
  signedInAs,
}: MagicLinkPartProps & { readonly token: string; readonly signedInAs: string | undefined }): ReactElement {
  const commands = useMagicLinkCommands();
  const goTo = useGoTo();
  const followStep = useFollowStep(returnTo);
  const [expired, setExpired] = useState<string | null>(null);
  // Someone signed in already is asked first: the link signs in with the account it was sent to, which may be another.
  const signedIn: OpenLinkSignedIn =
    signedInAs === undefined ? {} : { signedInAs, onStaySignedIn: (): void => goTo(placeAfterStaying(returnTo)) };

  if (expired !== null) {
    return (
      <>
        <AuthHeading icon={<LinkIcon className="text-warning" />} title="This link has expired" description={expired} />
        <Link to="/auth/login" search={{ returnTo }} className={buttonVariants({ size: "lg" })}>
          Sign in another way
        </Link>
      </>
    );
  }

  return (
    <>
      <AuthHeading
        icon={<MailIcon className="text-info" />}
        title={signedInAs === undefined ? "Signing you in" : "Sign in with this link?"}
        description={signedInAs === undefined ? "This takes a moment." : "Choose which account to use."}
      />
      <OpenLinkPanel
        actions={{ open: (): Promise<AuthStep> => commands.open(token) }}
        onNextStep={unlessExpired(setExpired, followStep)}
        copy={{ opening: "Signing you in…" }}
        {...signedIn}
      />
      <BackToSignIn returnTo={returnTo} />
    </>
  );
}

/** The inbox to check, with a way to send the link again. */
function LinkSent({ email, returnTo }: MagicLinkPartProps & { readonly email: string }): ReactElement {
  const commands = useMagicLinkCommands();
  const followStep = useFollowStep(returnTo);

  return (
    <>
      <AuthHeading icon={<MailIcon className="text-info" />} title="Check your email" description={magicLinkSentMessage(email)} />
      <CheckEmailPanel actions={{ resend: (): Promise<AuthStep> => commands.resend(email) }} onNextStep={followStep} />
      <BackToSignIn returnTo={returnTo} />
    </>
  );
}
