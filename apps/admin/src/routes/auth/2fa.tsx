import { routeHead } from "@repo/seo";
import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { ChallengeSearchSchema, requireChallenge, requireNoAdmin, TwoFactorScreen } from "../../features/auth";
import { twoFactorPage, withoutReferrer } from "../../lib/pages";
import { SITE } from "../../lib/site";

export const Route = createFileRoute("/auth/2fa")({
  validateSearch: ChallengeSearchSchema,
  beforeLoad: (input): { readonly challenge: string } => {
    requireNoAdmin(input);
    return requireChallenge(input);
  },
  // The address carries the challenge, which no other site should see.
  head: () => withoutReferrer(routeHead(SITE, twoFactorPage())),
  component: TwoFactor,
});

/** The two-factor screen, for the challenge the guard read and the page to return to from the address. */
function TwoFactor(): ReactElement {
  const { returnTo } = Route.useSearch();
  const { challenge } = Route.useRouteContext();

  return <TwoFactorScreen challenge={challenge} returnTo={returnTo} />;
}
