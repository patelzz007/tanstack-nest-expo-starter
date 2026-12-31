// The forgot-password form: one email field and "Send reset link". The answer is the same whether or not the address
// has an account, so the form only ever leads to "Check your email" or shows an error (too many tries, no connection).
import { type Email, ForgotPasswordSchema } from "@repo/contracts";
import { Alert } from "@repo/ui-native/components/alert";
import { Button } from "@repo/ui-native/components/button";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import { type ReactElement, useRef } from "react";
import { View } from "react-native";

import { useSignInCommands } from "../application/auth-commands";
import { useAuthCommand } from "../hooks/use-auth-command";
import { messageFor, useFormFeedback } from "../hooks/use-form-feedback";
import { EmailField } from "./auth-fields";

export interface ForgotPasswordFormProps {
  /** The address to start with, such as the one typed on the sign-in screen. */
  readonly defaultEmail: Email | undefined;
  /** Once the link is on its way to `email`. */
  readonly onSent: (email: Email) => void;
}

const FIELDS: readonly "email"[] = ["email"];

/** Asks for a reset link. */
export function ForgotPasswordForm({ defaultEmail = "", onSent }: ForgotPasswordFormProps): ReactElement {
  const commands = useSignInCommands();
  const feedback = useFormFeedback(FIELDS);
  // The address sent, for the screen that says where the link went.
  const sentTo = useRef("");
  // Asking for a reset answers a sent email or an error, which the form shows.
  const { pending, run } = useAuthCommand<"send">(feedback, (): void => onSent(sentTo.current));
  const form = useForm({
    defaultValues: { email: defaultEmail },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: ForgotPasswordSchema },
    onSubmitInvalid: (): void => feedback.focusFirst((): boolean => true),
    onSubmit: async ({ value }): Promise<void> => {
      const input = ForgotPasswordSchema.parse(value);
      sentTo.current = input.email;
      await run("send", () => commands.requestPasswordReset(input));
    },
  });
  const submit = (): void => void form.handleSubmit();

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
            returnKeyType="go"
            onSubmitEditing={submit}
            testID="forgot-password-email"
          />
        )}
      </form.Field>
      {feedback.formError === null ? null : <Alert tone="error" message={feedback.formError} />}
      <Button
        label={pending === null ? "Send reset link" : "Sending…"}
        size="lg"
        loading={pending !== null}
        disabled={pending !== null}
        onPress={submit}
      />
    </View>
  );
}
