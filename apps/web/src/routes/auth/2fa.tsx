import type { AuthStep } from "@repo/auth";
import { type TwoFactorActions, TwoFactorForm, type TwoFactorMode } from "@repo/auth/web/two-factor-form";
import type { BackupCodeInput, TwoFactorCodeInput } from "@repo/contracts";
import { routeHead } from "@repo/seo";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { ShieldCheckIcon } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";

import { useTwoFactorCommands } from "../../features/auth/application/auth-commands";
import { useFollowStep } from "../../features/auth/application/auth-steps";
import type { DemoGuide } from "../../features/auth/application/demo";
import { AuthHeading, BackToSignIn } from "../../features/auth/auth-page";
import { ChallengeSearchSchema } from "../../features/auth/auth-search";
import { TwoFactorDemoNote } from "../../features/auth/demo-notes";
import { requireSignedOut } from "../../features/auth/route-guards";
import { useAuthNavigator } from "../../features/auth/use-auth-navigator";
import { authPage, withoutReferrer } from "../../lib/pages";
import { SITE } from "../../lib/site";

/** What the page asks for, in each mode of the form. */
const DESCRIPTIONS: Readonly<Record<TwoFactorMode, string>> = {
  app: "Enter the 6-digit code from your authenticator app.",
  backup: "Enter one of the backup codes you saved when you turned on two-factor authentication.",
};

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

/** The code from the authenticator app, or a backup code, for the sign-in of the challenge. */
function TwoFactor(): ReactElement {
  const { challenge = "", returnTo } = Route.useSearch();
  const demo = Route.useRouteContext({ select: (context): DemoGuide | undefined => context.demo });
  const commands = useTwoFactorCommands();
  const followStep = useFollowStep(useAuthNavigator(), returnTo);
  const [mode, setMode] = useState<TwoFactorMode>("app");
  const actions = useMemo(
    (): TwoFactorActions => ({
      verifyTwoFactor: (input: TwoFactorCodeInput): Promise<AuthStep> => commands.verifyTwoFactor(challenge, input),
      redeemBackupCode: (input: BackupCodeInput): Promise<AuthStep> => commands.redeemBackupCode(challenge, input),
    }),
    [commands, challenge],
  );

  return (
    <>
      <AuthHeading
        title="Two-factor authentication"
        description={DESCRIPTIONS[mode]}
        icon={<ShieldCheckIcon className="text-success" />}
      />
      <TwoFactorForm actions={actions} onNextStep={followStep} onModeChange={setMode} />
      <TwoFactorDemoNote demo={demo} />
      <BackToSignIn returnTo={returnTo} />
    </>
  );
}
