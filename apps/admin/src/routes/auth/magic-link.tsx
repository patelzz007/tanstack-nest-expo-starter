import { CheckEmailPanel } from "@repo/auth/web/check-email-panel";
import { OpenLinkPanel, type OpenLinkSignedIn } from "@repo/auth/web/open-link-panel";
import { routeHead } from "@repo/seo";
import { buttonVariants } from "@repo/ui/components/button";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { LinkIcon, MailIcon } from "lucide-react";
import { type ReactElement, useState } from "react";

import { useMagicLinkCommands } from "../../features/auth/application/auth-commands";
import {
  type AuthStep,
  magicLinkSentMessage,
  staySignedIn,
  unlessExpired,
  useFollowStep,
} from "../../features/auth/application/auth-steps";
import { MagicLinkSearchSchema } from "../../features/auth/auth-search";
import { AuthHeading, BackToSignIn } from "../../features/auth/auth-shell";
import { EmailDemoNote } from "../../features/auth/demo-notes";
import { useAuthNavigator } from "../../features/auth/use-auth-navigator";
import { magicLinkPage, withoutReferrer } from "../../lib/pages";
import { SITE } from "../../lib/site";

export const Route = createFileRoute("/auth/magic-link")({
  validateSearch: MagicLinkSearchSchema,
  // Without a link to open or an address one went to, there is nothing to show here.
  beforeLoad: ({ search }): void => {
    if (search.token === undefined && search.email === undefined) {
      throw redirect({ to: "/auth/login", search: { returnTo: search.returnTo }, replace: true });
    }
  },
  // The address carries the link's token, which no other site should see.
  head: () => withoutReferrer(routeHead(SITE, magicLinkPage())),
  component: MagicLink,
});

/** Opening an emailed sign-in link, or, just after asking for one, being told to check the inbox. */
function MagicLink(): ReactElement {
  const { token, email = "", returnTo } = Route.useSearch();

  return token === undefined ? <LinkSent email={email} returnTo={returnTo} /> : <OpenLink token={token} returnTo={returnTo} />;
}

interface MagicLinkPartProps {
  readonly returnTo: string | undefined;
}

/** Signs in with the link's token, then goes on; an expired link says so, with the way to a new one. */
function OpenLink({ token, returnTo }: MagicLinkPartProps & { readonly token: string }): ReactElement {
  const commands = useMagicLinkCommands();
  const navigator = useAuthNavigator();
  const followStep = useFollowStep(navigator, returnTo);
  const [expired, setExpired] = useState<string | null>(null);
  // Someone signed in already is asked first: the link signs in with the account it was sent to, which may be another.
  const signedInAs = Route.useRouteContext({ select: (context): string | undefined => context.session?.user.email });
  const signedIn: OpenLinkSignedIn =
    signedInAs === undefined ? {} : { signedInAs, onStaySignedIn: staySignedIn(navigator, returnTo) };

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
  const { demo } = Route.useRouteContext();
  const commands = useMagicLinkCommands();
  const followStep = useFollowStep(useAuthNavigator(), returnTo);

  return (
    <>
      <AuthHeading icon={<MailIcon className="text-info" />} title="Check your email" description={magicLinkSentMessage(email)} />
      <CheckEmailPanel actions={{ resend: (): Promise<AuthStep> => commands.resend(email) }} onNextStep={followStep} />
      <BackToSignIn returnTo={returnTo} />
      <EmailDemoNote demo={demo} purpose="magicLink" email={email} />
    </>
  );
}
