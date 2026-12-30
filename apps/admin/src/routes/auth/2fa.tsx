import { TwoFactorForm, type TwoFactorMode } from "@repo/auth/web/two-factor-form";
import { routeHead } from "@repo/seo";
import { createFileRoute } from "@tanstack/react-router";
import { ShieldCheckIcon } from "lucide-react";
import { type ReactElement, useState } from "react";

import { useTwoFactorCommands } from "../../features/auth/application/auth-commands";
import { useFollowStep } from "../../features/auth/application/auth-steps";
import { ChallengeSearchSchema } from "../../features/auth/auth-search";
import { AuthHeading, BackToSignIn } from "../../features/auth/auth-shell";
import { TwoFactorDemoNote } from "../../features/auth/demo-notes";
import { requireChallenge, requireNoAdmin } from "../../features/auth/guards";
import { useAuthNavigator } from "../../features/auth/use-auth-navigator";
import { twoFactorPage, withoutReferrer } from "../../lib/pages";
import { SITE } from "../../lib/site";

/** What the page asks for, by the code the person is typing. */
const DESCRIPTIONS: Readonly<Record<TwoFactorMode, string>> = {
  app: "Enter the 6-digit code from your authenticator app.",
  backup: "Enter one of the backup codes you saved when you turned this on.",
};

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

/** The second step of signing in: a code from the authenticator app, or a backup code. */
function TwoFactor(): ReactElement {
  const { returnTo } = Route.useSearch();
  const { challenge, demo } = Route.useRouteContext();
  const commands = useTwoFactorCommands(challenge);
  const followStep = useFollowStep(useAuthNavigator(), returnTo);
  const [mode, setMode] = useState<TwoFactorMode>("app");

  return (
    <>
      <AuthHeading
        icon={<ShieldCheckIcon className="text-success" />}
        title="Two-factor authentication"
        description={DESCRIPTIONS[mode]}
      />
      <TwoFactorForm actions={commands} onNextStep={followStep} onModeChange={setMode} />
      <BackToSignIn returnTo={returnTo} />
      <TwoFactorDemoNote demo={demo} />
    </>
  );
}
