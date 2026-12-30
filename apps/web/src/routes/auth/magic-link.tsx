import { routeHead } from "@repo/seo";
import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { useEmailLinkCommands } from "../../features/auth/application/auth-commands";
import { EMAIL_SENT_COPY } from "../../features/auth/application/auth-copy";
import type { DemoGuide } from "../../features/auth/application/demo";
import { EmailLinkSearchSchema } from "../../features/auth/auth-search";
import { EmailLinkPage } from "../../features/auth/email-pages";
import { authPage, withoutReferrer } from "../../lib/pages";
import { SITE } from "../../lib/site";

// Open to anyone: the link in the email signs in whoever opens it, so it works signed in or not.
export const Route = createFileRoute("/auth/magic-link")({
  validateSearch: EmailLinkSearchSchema,
  head: () => withoutReferrer(routeHead(SITE, authPage("/auth/magic-link", "Sign in with a link"))),
  component: MagicLink,
});

/** The sign-in link on its way, or being opened. */
function MagicLink(): ReactElement {
  const { requestMagicLink, signInWithMagicLink } = useEmailLinkCommands();

  return (
    <EmailLinkPage
      search={Route.useSearch()}
      demo={Route.useRouteContext({ select: (context): DemoGuide | undefined => context.demo })}
      demoPurpose="magicLink"
      openingTitle="Signing you in"
      askingTitle="Sign in with this link?"
      open={signInWithMagicLink}
      resend={requestMagicLink}
      sentMessage={EMAIL_SENT_COPY.magicLink}
      withoutAddress="Open the link we emailed you to sign in."
      askAgain="Sign in to have a new one sent."
    />
  );
}
