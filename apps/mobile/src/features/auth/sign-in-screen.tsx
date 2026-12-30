// /auth/login: where a visit that needs an account starts. Signing in leads to `returnTo` (the page that sent the person
// here) or home; a two-factor code, an address to verify or a sent link opens its own screen, carrying `returnTo` on.
import { TextLink } from "@repo/ui-native/components/text-link";
import { useLocalSearchParams } from "expo-router";
import type { ReactElement } from "react";

import { AUTH_PATHS } from "./application/access";
import { AuthFrame, FrameFooter } from "./forms/auth-frame";
import { useAuthNavigation } from "./forms/auth-navigation";
import { AuthParamsSchema } from "./forms/auth-params";
import { DemoNote } from "./forms/demo-note";
import { SignInForm } from "./forms/sign-in-form";

/** The sign-in screen. */
export function SignInScreen(): ReactElement {
  const { returnTo } = AuthParamsSchema.parse(useLocalSearchParams());
  const navigation = useAuthNavigation(returnTo);

  return (
    <AuthFrame
      tagline="Sign in to pick up where you left off."
      title="Welcome back"
      description="Sign in to continue."
      testID="sign-in"
    >
      <SignInForm
        onNextStep={navigation.follow}
        onForgotPassword={(email: string | undefined): void =>
          navigation.open(AUTH_PATHS.forgotPassword, email === undefined ? {} : { email })
        }
      />
      <FrameFooter>
        <TextLink leadIn="New here?" label="Create an account" onPress={(): void => navigation.swap(AUTH_PATHS.register)} />
      </FrameFooter>
      <DemoNote hint="accounts" />
    </AuthFrame>
  );
}
