import { ChangePasswordForm } from "@repo/auth/web/change-password-form";
import { PasskeySettings } from "@repo/auth/web/passkey-settings";
import { SignOutEverywhere } from "@repo/auth/web/sign-out-everywhere";
import { TwoFactorSettings } from "@repo/auth/web/two-factor-settings";
import type { Passkey, SessionUser } from "@repo/contracts";
import type { ReactElement } from "react";

import { useAccountCommands } from "./application/account-commands";
import { AccountHeading } from "./components/account-shell";
import { useAccountOutcomes } from "./hooks/use-account-outcomes";

export interface AccountSecurityScreenProps {
  /** The admin signed in, as the account route's guard read it. */
  readonly user: SessionUser;
  /** The admin's passkeys, as the route's loader read them. */
  readonly passkeys: Passkey[];
}

/** The password, two-factor authentication, passkeys, and the sessions of the admin's account. */
export function AccountSecurityScreen({ user, passkeys }: AccountSecurityScreenProps): ReactElement {
  const commands = useAccountCommands();
  const outcomes = useAccountOutcomes();

  return (
    <>
      <AccountHeading title="Security" description="How you sign in to admin, and where you are signed in." />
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
