// The reset-password form: a new password with its strength meter, the same again to confirm it, and "Save password".
// The token comes from the emailed link and goes beside the input, never into it. What the reset answers goes to the
// screen: done, or a link that no longer works; a password the server refuses is shown beside the field.
import { ResetPasswordSchema } from "@repo/contracts";
import { Alert } from "@repo/ui-native/components/alert";
import { Button } from "@repo/ui-native/components/button";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import type { ReactElement } from "react";
import { View } from "react-native";

import { useSignInCommands } from "../application/auth-commands";
import { type NextStep, useAuthCommand } from "../hooks/use-auth-command";
import { messageFor, useFormFeedback } from "../hooks/use-form-feedback";
import { PasswordField } from "./auth-fields";
import { NewPasswordField } from "./new-password-field";

export interface ResetPasswordFormProps {
  /** The emailed link's token. */
  readonly token: string;
  /** Every step but `error`: back to sign in once the password is changed, or a link that has expired. */
  readonly onNextStep: (step: NextStep) => void;
}

type ResetField = "password" | "confirmPassword";
const FIELDS: readonly ResetField[] = ["password", "confirmPassword"];

/** Sets a new password from a reset link. */
export function ResetPasswordForm({ token, onNextStep }: ResetPasswordFormProps): ReactElement {
  const commands = useSignInCommands();
  const feedback = useFormFeedback(FIELDS);
  const { pending, run } = useAuthCommand<"save">(feedback, onNextStep);
  const form = useForm({
    defaultValues: { password: "", confirmPassword: "" },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: ResetPasswordSchema },
    onSubmitInvalid: ({ formApi }): void =>
      feedback.focusFirst((name: ResetField): boolean => Boolean(formApi.getFieldMeta(name)?.errors.length)),
    onSubmit: async ({ value }): Promise<void> => {
      await run("save", () => commands.resetPassword(token, ResetPasswordSchema.parse(value)));
    },
  });
  const submit = (): void => void form.handleSubmit();

  return (
    <View className="gap-4">
      <form.Field name="password">
        {(field): ReactElement => (
          <NewPasswordField
            label="New password"
            inputRef={feedback.inputRef("password")}
            value={field.state.value}
            error={messageFor(field.state.meta, feedback, "password")}
            onBlur={field.handleBlur}
            onChange={(value: string): void => {
              field.handleChange(value);
              feedback.clearField("password");
            }}
            returnKeyType="next"
            onSubmitEditing={(): void => feedback.focusFirst((name: ResetField): boolean => name === "confirmPassword")}
            testID="reset-password-password"
          />
        )}
      </form.Field>
      <form.Field name="confirmPassword">
        {(field): ReactElement => (
          <PasswordField
            label="Confirm new password"
            purpose="new"
            inputRef={feedback.inputRef("confirmPassword")}
            value={field.state.value}
            error={messageFor(field.state.meta, feedback, "confirmPassword")}
            onBlur={field.handleBlur}
            onChange={(value: string): void => {
              field.handleChange(value);
              feedback.clearField("confirmPassword");
            }}
            returnKeyType="go"
            onSubmitEditing={submit}
            testID="reset-password-confirm"
          />
        )}
      </form.Field>
      {feedback.formError === null ? null : <Alert tone="error" message={feedback.formError} />}
      <Button
        label={pending === null ? "Save password" : "Saving…"}
        size="lg"
        loading={pending !== null}
        disabled={pending !== null}
        onPress={submit}
      />
    </View>
  );
}
