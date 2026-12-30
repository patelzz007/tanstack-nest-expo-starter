// /auth/register: creating an account. It leads to "Check your email" (/auth/verify-email), which can send the link
// again; a provider signs in as on the sign-in screen. `returnTo` is carried on to wherever the person goes next.
import { TextLink } from "@repo/ui-native/components/text-link";
import { useLocalSearchParams } from "expo-router";
import type { ReactElement } from "react";

import { AUTH_PATHS } from "./application/access";
import type { NextStep } from "./forms/auth-command";
import { AuthFrame, FrameFooter } from "./forms/auth-frame";
import { useAuthNavigation } from "./forms/auth-navigation";
import { AuthParamsSchema } from "./forms/auth-params";
import { RegisterForm } from "./forms/register-form";

/** The register screen. */
export function RegisterScreen(): ReactElement {
  const { returnTo } = AuthParamsSchema.parse(useLocalSearchParams());
  const navigation = useAuthNavigation(returnTo);

  /** After registering, the verify-email screen says what was sent; anything else as on the sign-in screen. */
  const onNextStep = (step: NextStep, name: string): void => {
    if (step.kind === "verifyEmail") navigation.open(AUTH_PATHS.verifyEmail, { email: step.email, name, from: "register" });
    else navigation.follow(step);
  };

  return (
    <AuthFrame
      tagline="One account for web and mobile."
      title="Create your account"
      description="It takes less than a minute."
      testID="register"
    >
      <RegisterForm onNextStep={onNextStep} />
      <FrameFooter>
        <TextLink leadIn="Already have an account?" label="Sign in" onPress={(): void => navigation.swap(AUTH_PATHS.login)} />
      </FrameFooter>
    </AuthFrame>
  );
}
