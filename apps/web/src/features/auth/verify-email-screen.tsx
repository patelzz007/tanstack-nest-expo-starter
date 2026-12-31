import type { ReactElement } from "react";

import { useEmailLinkCommands } from "./application/auth-commands";
import { EMAIL_SENT_COPY } from "./application/auth-copy";
import { EmailLinkPage, type EmailLinkSearch } from "./components/email-pages";

export interface VerifyEmailScreenProps {
  /** The address the email went to, or the link's token, and the page to return to, as the route's search gave them. */
  readonly search: EmailLinkSearch;
}

/** The verification email on its way, or its link being opened, which signs in. */
export function VerifyEmailScreen({ search }: VerifyEmailScreenProps): ReactElement {
  const { resendVerification, verifyEmail } = useEmailLinkCommands();

  return (
    <EmailLinkPage
      search={search}
      openingTitle="Verifying your email"
      askingTitle="Open this verification link?"
      open={verifyEmail}
      resend={resendVerification}
      sentMessage={EMAIL_SENT_COPY.verification}
      withoutAddress="Open the link we emailed you to verify your address."
      askAgain="Sign in to get a new one."
    />
  );
}
