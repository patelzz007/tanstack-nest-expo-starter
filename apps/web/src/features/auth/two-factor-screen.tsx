import type { AuthStep } from "@repo/auth";
import { type TwoFactorActions, TwoFactorForm, type TwoFactorMode } from "@repo/auth/web/two-factor-form";
import type { BackupCodeInput, TwoFactorCodeInput } from "@repo/contracts";
import { ShieldCheckIcon } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";

import { useTwoFactorCommands } from "./application/auth-commands";
import { AuthHeading, BackToSignIn } from "./components/auth-frame";
import { useFollowStep } from "./hooks/use-follow-step";

/** What the page asks for, in each mode of the form. */
const DESCRIPTIONS: Readonly<Record<TwoFactorMode, string>> = {
  app: "Enter the 6-digit code from your authenticator app.",
  backup: "Enter one of the backup codes you saved when you turned on two-factor authentication.",
};

export interface TwoFactorScreenProps {
  /** The challenge of the sign-in this finishes. The route sends a visit without one back to sign in. */
  readonly challenge: string;
  /** The page to go on to once signed in, as the route's search gave it. */
  readonly returnTo: string | undefined;
}

/** The code from the authenticator app, or a backup code, for the sign-in of the challenge. */
export function TwoFactorScreen({ challenge, returnTo }: TwoFactorScreenProps): ReactElement {
  const commands = useTwoFactorCommands();
  const followStep = useFollowStep(returnTo);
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
      <BackToSignIn returnTo={returnTo} />
    </>
  );
}
