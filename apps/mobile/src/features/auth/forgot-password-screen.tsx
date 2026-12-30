// /auth/forgot-password: asks for a reset link, then says where it went (in words that never reveal whether the
// address has an account) with the same screen, so going back leads to where the person came from, not to the form.
import type { Email } from "@repo/contracts";
import { TextLink } from "@repo/ui-native/components/text-link";
import { useLocalSearchParams } from "expo-router";
import KeyRoundIcon from "lucide-react-native/icons/key-round";
import { type ReactElement, useState } from "react";

import { AUTH_PATHS } from "./application/access";
import { useSignInCommands } from "./application/auth-commands";
import { AUTH_MESSAGES } from "./application/auth-display";
import type { AuthDemo } from "./application/auth-runtime";
import { AuthFrame, FrameFooter } from "./forms/auth-frame";
import { useAuthNavigation } from "./forms/auth-navigation";
import { EmailParamsSchema } from "./forms/auth-params";
import { EmailSent } from "./forms/email-sent";
import { ForgotPasswordForm } from "./forms/forgot-password-form";

const TAGLINE = "Let us get you back in.";

/** The forgot-password screen. */
export function ForgotPasswordScreen(): ReactElement {
  const { returnTo, email } = EmailParamsSchema.parse(useLocalSearchParams());
  const navigation = useAuthNavigation(returnTo);
  const commands = useSignInCommands();
  const [sentTo, setSentTo] = useState<Email | null>(null);
  const signIn = (): void => navigation.swap(AUTH_PATHS.login);

  if (sentTo !== null) {
    return (
      <EmailSent
        tagline={TAGLINE}
        message={AUTH_MESSAGES.passwordResetSent(sentTo)}
        resentMessage={AUTH_MESSAGES.passwordResetSent(sentTo)}
        resend={() => commands.requestPasswordReset({ email: sentTo })}
        onOpenLink={(demo: AuthDemo): void =>
          navigation.open(AUTH_PATHS.resetPassword, { token: demo.linkToken("resetPassword", sentTo) })
        }
        footer={<TextLink leadIn="Remembered it?" label="Sign in" onPress={signIn} />}
        testID="forgot-password-sent"
      />
    );
  }
  return (
    <AuthFrame
      tagline={TAGLINE}
      title="Forgot your password?"
      description="Enter your email and we will send you a reset link."
      badge={{ icon: KeyRoundIcon, tone: "warning" }}
      testID="forgot-password"
    >
      <ForgotPasswordForm defaultEmail={email} onSent={setSentTo} />
      <FrameFooter>
        <TextLink leadIn="Remembered it?" label="Sign in" onPress={signIn} />
      </FrameFooter>
    </AuthFrame>
  );
}
