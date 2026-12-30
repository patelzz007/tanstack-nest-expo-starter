// /auth/magic-link: "Check your email" once a sign-in link was asked for, with "Send it again". Opened from the emailed
// link (`?token=`), it signs the person in, or asks for their two-factor code first, and goes on to where they were
// headed.
import type { Email } from "@repo/contracts";
import { TextLink } from "@repo/ui-native/components/text-link";
import { useLocalSearchParams } from "expo-router";
import type { ReactElement } from "react";

import { AUTH_PATHS } from "./application/access";
import { useSignInCommands } from "./application/auth-commands";
import { AUTH_MESSAGES } from "./application/auth-display";
import type { AuthDemo } from "./application/auth-runtime";
import { useAuthNavigation } from "./forms/auth-navigation";
import { MagicLinkParamsSchema } from "./forms/auth-params";
import { EmailSent } from "./forms/email-sent";
import { OpenLink } from "./forms/open-link";

const TAGLINE = "Sign in without a password.";

/** What the screen says was sent. */
function sentMessage(email: Email | undefined): string {
  return email === undefined ? "Open the link in the email we sent you to sign in." : AUTH_MESSAGES.magicLinkSent(email);
}

/** The magic-link screen. */
export function MagicLinkScreen(): ReactElement {
  const { returnTo, token, email } = MagicLinkParamsSchema.parse(useLocalSearchParams());
  const navigation = useAuthNavigation(returnTo);
  const commands = useSignInCommands();
  const signIn = (): void => navigation.swap(AUTH_PATHS.login);

  if (token !== undefined) {
    return (
      <OpenLink
        tagline={TAGLINE}
        open={() => commands.signInWithMagicLink(token)}
        onNextStep={navigation.follow}
        onSignIn={signIn}
        onStay={navigation.leave}
      />
    );
  }
  return (
    <EmailSent
      tagline={TAGLINE}
      message={sentMessage(email)}
      resentMessage={sentMessage(email)}
      resend={email === undefined ? undefined : () => commands.requestMagicLink({ email })}
      onOpenLink={
        email === undefined
          ? undefined
          : (demo: AuthDemo): void => navigation.open(AUTH_PATHS.magicLink, { token: demo.linkToken("magicLink", email) })
      }
      footer={<TextLink label="Back to sign in" onPress={signIn} />}
      testID="magic-link"
    />
  );
}
