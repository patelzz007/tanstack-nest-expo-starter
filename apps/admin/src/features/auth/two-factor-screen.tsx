import { TwoFactorForm, type TwoFactorMode } from "@repo/auth/web/two-factor-form";
import { ShieldCheckIcon } from "lucide-react";
import { type ReactElement, useState } from "react";

import { useTwoFactorCommands } from "./application/auth-commands";
import { AuthHeading, BackToSignIn } from "./components/auth-shell";
import { useFollowStep } from "./hooks/use-follow-step";

/** What the page asks for, by the code the person is typing. */
const DESCRIPTIONS: Readonly<Record<TwoFactorMode, string>> = {
  app: "Enter the 6-digit code from your authenticator app.",
  backup: "Enter one of the backup codes you saved when you turned this on.",
};

export interface TwoFactorScreenProps {
  /** The challenge the password step gave, as the route's guard read it from the address. */
  readonly challenge: string;
  /** The page to go on to once signed in, as the route's search gave it. */
  readonly returnTo: string | undefined;
}

/** The second step of signing in: a code from the authenticator app, or a backup code. */
export function TwoFactorScreen({ challenge, returnTo }: TwoFactorScreenProps): ReactElement {
  const commands = useTwoFactorCommands(challenge);
  const followStep = useFollowStep(returnTo);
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
    </>
  );
}
