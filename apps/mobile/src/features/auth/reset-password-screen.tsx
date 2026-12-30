// /auth/reset-password?token=…: choosing a new password from the emailed link. Once saved, the screen says so and
// leads to sign in with the new one; a link that has expired, was used, or is missing says so and offers a new one.
import { Button } from "@repo/ui-native/components/button";
import { useLocalSearchParams } from "expo-router";
import CircleCheckIcon from "lucide-react-native/icons/circle-check";
import KeyRoundIcon from "lucide-react-native/icons/key-round";
import { type ReactElement, useState } from "react";

import { AUTH_PATHS } from "./application/access";
import { AUTH_MESSAGES } from "./application/auth-display";
import type { NextStep } from "./forms/auth-command";
import { AuthFrame } from "./forms/auth-frame";
import { useAuthNavigation } from "./forms/auth-navigation";
import { LinkParamsSchema } from "./forms/auth-params";
import { LinkExpired } from "./forms/link-expired";
import { ResetPasswordForm } from "./forms/reset-password-form";

const TAGLINE = "Almost there.";

/** Where the screen is: the form, the password changed, or a link that does not work. */
type ResetState = "form" | "done" | "expired";

/** The reset-password screen. */
export function ResetPasswordScreen(): ReactElement {
  const { returnTo, token } = LinkParamsSchema.parse(useLocalSearchParams());
  const navigation = useAuthNavigation(returnTo);
  const [state, setState] = useState<ResetState>(token === undefined ? "expired" : "form");

  /** Resetting answers a changed password, which leads to sign in, or a link that has expired. */
  const onNextStep = (step: NextStep): void => setState(step.kind === "linkExpired" ? "expired" : "done");

  if (state === "expired" || token === undefined) {
    return (
      <LinkExpired
        tagline={TAGLINE}
        actionLabel="Ask for a new link"
        onAction={(): void => navigation.swap(AUTH_PATHS.forgotPassword)}
      />
    );
  }
  if (state === "done") {
    return (
      <AuthFrame
        tagline={TAGLINE}
        title="Password changed"
        description={AUTH_MESSAGES.passwordReset}
        badge={{ icon: CircleCheckIcon, tone: "success" }}
        testID="reset-password-done"
      >
        <Button label="Sign in" size="lg" onPress={(): void => navigation.swap(AUTH_PATHS.login)} />
      </AuthFrame>
    );
  }
  return (
    <AuthFrame
      tagline={TAGLINE}
      title="Choose a new password"
      description="You will be signed out on your other devices."
      badge={{ icon: KeyRoundIcon, tone: "info" }}
      testID="reset-password"
    >
      <ResetPasswordForm token={token} onNextStep={onNextStep} />
    </AuthFrame>
  );
}
