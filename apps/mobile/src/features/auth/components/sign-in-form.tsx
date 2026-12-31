// The sign-in form of the phone: email and password, then "Email a link" and "Passkey", then the providers, two per
// row. What each button does is a command of the feature's application layer; where to go next goes out through
// `onNextStep`, so the form never navigates. Errors appear beside their field, or above the button when they concern
// the whole form: a wrong password never says which of the two was wrong. What was typed stays.
import { type AuthProvider, EmailSchema, MagicLinkSchema, SignInSchema } from "@repo/contracts";
import { Alert } from "@repo/ui-native/components/alert";
import { Button } from "@repo/ui-native/components/button";
import { Icon } from "@repo/ui-native/components/icon";
import { ProviderButtons } from "@repo/ui-native/components/provider-buttons";
import { TextLink } from "@repo/ui-native/components/text-link";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import FingerprintIcon from "lucide-react-native/icons/fingerprint-pattern";
import MailIcon from "lucide-react-native/icons/mail";
import type { ReactElement } from "react";
import { View } from "react-native";

import { useSignInCommands } from "../application/auth-commands";
import { AUTH_PROVIDERS } from "../application/auth-display";
import { type NextStep, useAuthCommand } from "../hooks/use-auth-command";
import { messageFor, useFormFeedback } from "../hooks/use-form-feedback";
import { EmailField, PasswordField } from "./auth-fields";

export interface SignInFormProps {
  /** Every step but `error`, which the form shows itself. */
  readonly onNextStep: (step: NextStep) => void;
  /** "Forgot password?", with the address typed so far when it is one, so that it need not be typed again. */
  readonly onForgotPassword: (email: string | undefined) => void;
}

type SignInField = "email" | "password";
const FIELDS: readonly SignInField[] = ["email", "password"];

/** What is under way. Only one thing at a time: a second press waits for the first to answer. */
type Pending =
  | { readonly action: "password" | "link" | "passkey" }
  | { readonly action: "provider"; readonly provider: AuthProvider };

/** Signs in with a password, an emailed link, a passkey or a provider. */
export function SignInForm({ onNextStep, onForgotPassword }: SignInFormProps): ReactElement {
  const commands = useSignInCommands();
  const feedback = useFormFeedback(FIELDS);
  const { pending, run } = useAuthCommand<Pending>(feedback, onNextStep);

  const form = useForm({
    defaultValues: { email: "", password: "" },
    // Complains when the form is sent, and from then on while typing.
    validationLogic: revalidateLogic(),
    validators: { onDynamic: SignInSchema },
    onSubmitInvalid: ({ formApi }): void =>
      feedback.focusFirst((name: SignInField): boolean => Boolean(formApi.getFieldMeta(name)?.errors.length)),
    onSubmit: async ({ value }): Promise<void> => {
      await run({ action: "password" }, () => commands.signIn(SignInSchema.parse(value)));
    },
  });

  const submit = (): void => void form.handleSubmit();

  /** Emails a sign-in link to the address typed, which is all it needs. */
  const emailLink = (): void => {
    const parsed = MagicLinkSchema.safeParse({ email: form.getFieldValue("email") });
    if (parsed.success) {
      void run({ action: "link" }, () => commands.requestMagicLink(parsed.data));
      return;
    }
    for (const issue of parsed.error.issues.slice(0, 1)) feedback.show({ message: issue.message, field: "email" });
  };

  const forgotPassword = (): void => onForgotPassword(EmailSchema.safeParse(form.getFieldValue("email")).data);

  return (
    <View className="gap-4">
      <form.Field name="email">
        {(field): ReactElement => (
          <EmailField
            label="Email"
            inputRef={feedback.inputRef("email")}
            value={field.state.value}
            error={messageFor(field.state.meta, feedback, "email")}
            onBlur={field.handleBlur}
            onChange={(value: string): void => {
              field.handleChange(value);
              feedback.clearField("email");
            }}
            returnKeyType="next"
            onSubmitEditing={(): void => feedback.focusFirst((name: SignInField): boolean => name === "password")}
            testID="sign-in-email"
          />
        )}
      </form.Field>
      <form.Field name="password">
        {(field): ReactElement => (
          <PasswordField
            label="Password"
            purpose="current"
            inputRef={feedback.inputRef("password")}
            value={field.state.value}
            error={messageFor(field.state.meta, feedback, "password")}
            onBlur={field.handleBlur}
            onChange={(value: string): void => {
              field.handleChange(value);
              feedback.clearField("password");
            }}
            returnKeyType="go"
            onSubmitEditing={submit}
            testID="sign-in-password"
          />
        )}
      </form.Field>
      <TextLink label="Forgot password?" onPress={forgotPassword} className="self-end" />
      {feedback.formError === null ? null : <Alert tone="error" message={feedback.formError} />}
      <Button
        label={pending?.action === "password" ? "Signing in…" : "Sign in"}
        size="lg"
        loading={pending?.action === "password"}
        disabled={pending !== null}
        onPress={submit}
      />
      <View className="flex-row gap-2">
        <Button
          label="Email a link"
          variant="secondary"
          className="flex-1"
          leading={<Icon icon={MailIcon} size="sm" colorClassName="accent-info" />}
          loading={pending?.action === "link"}
          disabled={pending !== null}
          onPress={emailLink}
        />
        <Button
          label="Passkey"
          variant="secondary"
          className="flex-1"
          leading={<Icon icon={FingerprintIcon} size="sm" colorClassName="accent-success" />}
          loading={pending?.action === "passkey"}
          disabled={pending !== null}
          onPress={(): void => void run({ action: "passkey" }, commands.signInWithPasskey)}
        />
      </View>
      <ProviderButtons
        label="Or continue with"
        providers={AUTH_PROVIDERS}
        pendingId={pending?.action === "provider" ? pending.provider : null}
        disabled={pending !== null}
        onSelect={(provider: AuthProvider): void =>
          void run({ action: "provider", provider }, () => commands.signInWithProvider(provider))
        }
        testID="sign-in-provider"
      />
    </View>
  );
}
