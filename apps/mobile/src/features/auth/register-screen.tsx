// /auth/register: creating an account. It leads to "Check your email" (/auth/verify-email), which can send the link
// again; a provider signs in as on the sign-in screen. `returnTo` is carried on to wherever the person goes next.
import { TextLink } from "@repo/ui-native/components/text-link";
import { useLocalSearchParams } from "expo-router";
import type { ReactElement } from "react";

import { AUTH_PATHS } from "./application/access";
import { AuthFrame, FrameFooter } from "./components/auth-frame";
import { RegisterForm } from "./components/register-form";
import type { NextStep } from "./hooks/use-auth-command";
import { useAuthNavigation } from "./hooks/use-auth-navigation";
import { AuthParamsSchema } from "./models/auth-params";

/** The register screen. */
export function RegisterScreen(): ReactElement {
  const { returnTo } = AuthParamsSchema.parse(useLocalSearchParams());
  const navigation = useAuthNavigation(returnTo);

  /** After registering, the verify-email screen says what was sent; anything else as on the sign-in screen. */
  const onNextStep = (step: NextStep): void => {
    if (step.kind === "verifyEmail") navigation.open(AUTH_PATHS.verifyEmail, { email: step.email, from: "register" });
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
