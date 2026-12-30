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

// Open to anyone: the link in the email is what proves the address, signed in or not.
export const Route = createFileRoute("/auth/verify-email")({
  validateSearch: EmailLinkSearchSchema,
  head: () => withoutReferrer(routeHead(SITE, authPage("/auth/verify-email", "Verify your email"))),
  component: VerifyEmail,
});

/** The verification email on its way, or its link being opened, which signs in. */
function VerifyEmail(): ReactElement {
  const { resendVerification, verifyEmail } = useEmailLinkCommands();

  return (
    <EmailLinkPage
      search={Route.useSearch()}
      demo={Route.useRouteContext({ select: (context): DemoGuide | undefined => context.demo })}
      demoPurpose="verifyEmail"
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
