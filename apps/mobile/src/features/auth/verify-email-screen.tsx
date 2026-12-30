// /auth/verify-email: "Check your email" after registering, or after signing in with an address not verified yet, with
// "Send it again" and a way back for a wrong address: "Start over" on register after registering, "Back to sign in"
// otherwise, where the address was typed. Opened from the emailed link (`?token=`), it verifies the address, which signs
// the person in, and goes on to where they were headed.
import type { Email } from "@repo/contracts";
import { TextLink } from "@repo/ui-native/components/text-link";
import { useLocalSearchParams } from "expo-router";
import type { ReactElement } from "react";

import { AUTH_PATHS } from "./application/access";
import { useSignInCommands } from "./application/auth-commands";
import { AUTH_MESSAGES } from "./application/auth-display";
import type { AuthDemo } from "./application/auth-runtime";
import { useAuthNavigation } from "./forms/auth-navigation";
import { VerifyEmailParamsSchema } from "./forms/auth-params";
import { EmailSent } from "./forms/email-sent";
import { OpenLink } from "./forms/open-link";

const TAGLINE = "One more step.";

/** What the screen says was sent: the address is known unless the screen was opened without one. */
function sentMessage(email: Email | undefined, isAfterRegister: boolean): string {
  if (email === undefined) return "Open the link in the email we sent you to verify your address.";
  return isAfterRegister ? AUTH_MESSAGES.registered(email) : AUTH_MESSAGES.emailNotVerified(email);
}

/** The verify-email screen. */
export function VerifyEmailScreen(): ReactElement {
  const { returnTo, token, email, name, from } = VerifyEmailParamsSchema.parse(useLocalSearchParams());
  const navigation = useAuthNavigation(returnTo);
  const commands = useSignInCommands();
  const signIn = (): void => navigation.swap(AUTH_PATHS.login);

  if (token !== undefined) {
    return (
      <OpenLink
        tagline={TAGLINE}
        open={() => commands.verifyEmail(token)}
        onNextStep={navigation.follow}
        onSignIn={signIn}
        onStay={navigation.leave}
      />
    );
  }
  return (
    <EmailSent
      tagline={TAGLINE}
      message={sentMessage(email, from === "register")}
      resentMessage={email === undefined ? "" : AUTH_MESSAGES.verificationResent(email)}
      resend={email === undefined ? undefined : () => commands.resendVerification(email)}
      onOpenLink={
        email === undefined
          ? undefined
          : (demo: AuthDemo): void =>
              navigation.open(AUTH_PATHS.verifyEmail, { token: demo.linkToken("verifyEmail", email, name) })
      }
      footer={
        from === "register" ? (
          <TextLink leadIn="Wrong address?" label="Start over" onPress={(): void => navigation.swap(AUTH_PATHS.register)} />
        ) : (
          <TextLink leadIn="Wrong address?" label="Back to sign in" onPress={signIn} />
        )
      }
      testID="verify-email"
    />
  );
}
