import { ChangePasswordForm } from "@repo/auth/web/change-password-form";
import { PasskeySettings } from "@repo/auth/web/passkey-settings";
import { SignOutEverywhere } from "@repo/auth/web/sign-out-everywhere";
import { TwoFactorSettings } from "@repo/auth/web/two-factor-settings";
import type { Passkey } from "@repo/contracts";
import { routeHead } from "@repo/seo";
import { createFileRoute, useLocation } from "@tanstack/react-router";
import { type ReactElement, useMemo } from "react";

import { AccountHeading } from "../../features/auth/account-shell";
import { accountOutcomes, useAccountCommands } from "../../features/auth/application/account-commands";
import { readPasskeys } from "../../features/auth/application/auth-queries";
import { useAccountNavigator } from "../../features/auth/use-account-navigator";
import { securityPage } from "../../lib/pages";
import { SITE } from "../../lib/site";

export const Route = createFileRoute("/account/security")({
  // Read on the server too, so the list is in the HTML; read again whenever a passkey is added or removed.
  loader: ({ context }): Promise<Passkey[]> => readPasskeys(context.auth),
  head: () => routeHead(SITE, securityPage()),
  component: Security,
});

/** The password, two-factor authentication, passkeys, and the sessions of the account. */
function Security(): ReactElement {
  const { user } = Route.useRouteContext({ select: (context) => context.account });
  const passkeys = Route.useLoaderData();
  const commands = useAccountCommands();
  const navigator = useAccountNavigator();
  const href = useLocation({ select: (location) => location.href });
  const outcomes = useMemo(() => accountOutcomes(navigator, href), [navigator, href]);

  return (
    <>
      <AccountHeading title="Security" description="How you sign in, and where you are signed in." />
      <ChangePasswordForm changePassword={commands.changePassword} onSignedOut={outcomes.onSignedOut} />
      <TwoFactorSettings
        isEnabled={user.twoFactorEnabled}
        startTwoFactorSetup={commands.startTwoFactorSetup}
        confirmTwoFactorSetup={commands.confirmTwoFactorSetup}
        disableTwoFactor={commands.disableTwoFactor}
        regenerateBackupCodes={commands.regenerateBackupCodes}
        onSessionChange={outcomes.onSessionChange}
        onSignedOut={outcomes.onSignedOut}
      />
      <PasskeySettings
        passkeys={passkeys}
        addPasskey={commands.addPasskey}
        removePasskey={commands.removePasskey}
        onChange={outcomes.onSessionChange}
        onSignedOut={outcomes.onSignedOut}
      />
      <SignOutEverywhere
        signOutEverywhere={commands.signOutEverywhere}
        onDone={outcomes.onEnded}
        onSignedOut={outcomes.onSignedOut}
      />
    </>
  );
}
