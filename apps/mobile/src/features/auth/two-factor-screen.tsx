// /auth/2fa?challenge=…: the second step of signing in, for an account with two-factor on. A code from the
// authenticator app, or a backup code instead; then on to `returnTo`, as after any sign-in. Opened without its challenge,
// or once the challenge has expired, it says to sign in again.
import { AuthTokenSchema } from "@repo/contracts";
import { Alert } from "@repo/ui-native/components/alert";
import { Button } from "@repo/ui-native/components/button";
import { TextLink } from "@repo/ui-native/components/text-link";
import { useLocalSearchParams } from "expo-router";
import ShieldCheckIcon from "lucide-react-native/icons/shield-check";
import { type ReactElement, useState } from "react";

import { AUTH_PATHS } from "./application/access";
import { AUTH_MESSAGES } from "./application/auth-display";
import type { NextStep } from "./forms/auth-command";
import { AuthFrame, FrameFooter } from "./forms/auth-frame";
import { useAuthNavigation } from "./forms/auth-navigation";
import { AuthParamsSchema } from "./forms/auth-params";
import { DemoNote } from "./forms/demo-note";
import type { FormFeedback } from "./forms/form-feedback";
import { BackupCodeForm, TwoFactorCodeForm } from "./forms/two-factor-form";

/** The challenge of the first step, which an address anyone can write may lack. */
const TwoFactorParamsSchema = AuthParamsSchema.extend({
  challenge: AuthTokenSchema.optional().catch(undefined),
});

const TAGLINE = "Keeping your account safe.";

/** The two-factor screen. */
export function TwoFactorScreen(): ReactElement {
  const { returnTo, challenge } = TwoFactorParamsSchema.parse(useLocalSearchParams());
  const navigation = useAuthNavigation(returnTo);
  const [usesBackupCode, setUsesBackupCode] = useState(false);
  const signIn = (): void => navigation.swap(AUTH_PATHS.login);

  /** A challenge that took too long is said on the form, which offers the way back; anything else moves on. */
  const onNextStep = (step: NextStep, feedback: Pick<FormFeedback<"code">, "show">): void => {
    if (step.kind === "signIn") feedback.show({ message: step.message });
    else navigation.follow(step);
  };

  if (challenge === undefined) {
    return (
      <AuthFrame
        tagline={TAGLINE}
        title="Two-factor authentication"
        description="The code goes with a sign-in, which has to start again."
        badge={{ icon: ShieldCheckIcon, tone: "success" }}
        testID="two-factor"
      >
        <Alert tone="error" message={AUTH_MESSAGES.challengeExpired} />
        <Button label="Back to sign in" size="lg" onPress={signIn} />
      </AuthFrame>
    );
  }
  return (
    <AuthFrame
      tagline={TAGLINE}
      title="Two-factor authentication"
      description={usesBackupCode ? "Enter one of your backup codes." : "Enter the 6-digit code from your authenticator app."}
      badge={{ icon: ShieldCheckIcon, tone: "success" }}
      testID="two-factor"
    >
      {usesBackupCode ? (
        <BackupCodeForm challenge={challenge} onNextStep={onNextStep} onSwitch={(): void => setUsesBackupCode(false)} />
      ) : (
        <TwoFactorCodeForm challenge={challenge} onNextStep={onNextStep} onSwitch={(): void => setUsesBackupCode(true)} />
      )}
      <FrameFooter>
        <TextLink leadIn="Not you?" label="Back to sign in" onPress={signIn} />
      </FrameFooter>
      <DemoNote hint="codes" />
    </AuthFrame>
  );
}
