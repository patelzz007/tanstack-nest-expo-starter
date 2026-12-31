import type { ReactElement } from "react";

import { useEmailLinkCommands } from "./application/auth-commands";
import { EMAIL_SENT_COPY } from "./application/auth-copy";
import { EmailLinkPage, type EmailLinkSearch } from "./components/email-pages";

export interface MagicLinkScreenProps {
  /** The address the link went to, or the link's token, and the page to return to, as the route's search gave them. */
  readonly search: EmailLinkSearch;
}

/** The sign-in link on its way, or being opened. */
export function MagicLinkScreen({ search }: MagicLinkScreenProps): ReactElement {
  const { requestMagicLink, signInWithMagicLink } = useEmailLinkCommands();

  return (
    <EmailLinkPage
      search={search}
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
