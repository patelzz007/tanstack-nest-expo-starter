import { routeHead } from "@repo/seo";
import { createFileRoute, redirect } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { ChallengeSearchSchema, requireSignedOut, TwoFactorScreen } from "../../features/auth";
import { authPage, withoutReferrer } from "../../lib/pages";
import { SITE } from "../../lib/site";

// The second step of a sign-in. Without the challenge of a sign-in there is nothing to finish, so it starts over. The
// challenge is in the address, so the page sends no referrer.
export const Route = createFileRoute("/auth/2fa")({
  validateSearch: ChallengeSearchSchema,
  beforeLoad: (options): void => {
    requireSignedOut(options);
    const { challenge, returnTo } = options.search;
    if (challenge === undefined) throw redirect({ to: "/auth/login", search: { returnTo }, replace: true });
  },
  head: () => withoutReferrer(routeHead(SITE, authPage("/auth/2fa", "Two-factor authentication"))),
  component: TwoFactor,
});

/** The two-factor screen, for the challenge in the address. */
function TwoFactor(): ReactElement {
  const { challenge = "", returnTo } = Route.useSearch();

  return <TwoFactorScreen challenge={challenge} returnTo={returnTo} />;
}
