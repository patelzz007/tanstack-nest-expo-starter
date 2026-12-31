// The second step of signing in: the six-digit code from the authenticator app, which sends itself once the last digit
// is typed or a code is pasted, or a backup code instead. The challenge from the first step goes beside the input. A
// wrong code is named under the boxes and keeps what was typed; a challenge that took too long says to sign in again.
import { BackupCodeSchema, TwoFactorCodeSchema } from "@repo/contracts";
import { Alert } from "@repo/ui-native/components/alert";
import { Button } from "@repo/ui-native/components/button";
import { Field } from "@repo/ui-native/components/field";
import { Input } from "@repo/ui-native/components/input";
import { InputOTP } from "@repo/ui-native/components/input-otp";
import { TextLink } from "@repo/ui-native/components/text-link";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import type { ReactElement } from "react";
import { View } from "react-native";

import { useSignInCommands } from "../application/auth-commands";
import { type NextStep, useAuthCommand } from "../hooks/use-auth-command";
import { type FormFeedback, messageFor, useFormFeedback } from "../hooks/use-form-feedback";

export interface TwoFactorFormProps {
  /** The challenge the sign-in answered with. */
  readonly challenge: string;
  /** Every step but `error`: signed in, or a challenge that has expired. */
  readonly onNextStep: (step: NextStep, feedback: Pick<FormFeedback<"code">, "show">) => void;
  /** Switches to the other kind of code. */
  readonly onSwitch: () => void;
}

const FIELDS: readonly "code"[] = ["code"];
const CODE_LENGTH = 6;
const NOT_A_DIGIT = /\D/gu;

/** Keeps the digits of what was typed or pasted ("123 456" is 123456). */
function digitsOf(text: string): string {
  return text.replace(NOT_A_DIGIT, "");
}

/** The code from the authenticator app. */
export function TwoFactorCodeForm({ challenge, onNextStep, onSwitch }: TwoFactorFormProps): ReactElement {
  const commands = useSignInCommands();
  const feedback = useFormFeedback(FIELDS);
  const { pending, run } = useAuthCommand<"verify">(feedback, (step: NextStep): void => onNextStep(step, feedback));
  const form = useForm({
    defaultValues: { code: "" },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: TwoFactorCodeSchema },
    onSubmitInvalid: (): void => feedback.focusFirst((): boolean => true),
    onSubmit: async ({ value }): Promise<void> => {
      await run("verify", () => commands.verifyTwoFactor(challenge, TwoFactorCodeSchema.parse(value)));
    },
  });
  const submit = (): void => void form.handleSubmit();

  return (
    <View className="gap-4">
      <form.Field name="code">
        {(field): ReactElement => {
          const error = messageFor(field.state.meta, feedback, "code");
          return (
            <Field error={error} className="items-center">
              <InputOTP
                ref={feedback.inputRef("code")}
                value={field.state.value}
                onChange={(value: string): void => {
                  field.handleChange(value);
                  feedback.clearField("code");
                }}
                onComplete={submit}
                onBlur={field.handleBlur}
                normalize={digitsOf}
                length={CODE_LENGTH}
                autoFocus
                invalid={error !== undefined}
                accessibilityLabel="Six-digit code"
                testID="two-factor-code"
              />
            </Field>
          );
        }}
      </form.Field>
      {feedback.formError === null ? null : <Alert tone="error" message={feedback.formError} />}
      <Button
        label={pending === null ? "Verify" : "Verifying…"}
        size="lg"
        loading={pending !== null}
        disabled={pending !== null}
        onPress={submit}
      />
      <TextLink label="Use a backup code instead" role="button" onPress={onSwitch} />
    </View>
  );
}

/** A backup code, for when the authenticator app is not at hand. */
export function BackupCodeForm({ challenge, onNextStep, onSwitch }: TwoFactorFormProps): ReactElement {
  const commands = useSignInCommands();
  const feedback = useFormFeedback(FIELDS);
  const { pending, run } = useAuthCommand<"verify">(feedback, (step: NextStep): void => onNextStep(step, feedback));
  const form = useForm({
    defaultValues: { code: "" },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: BackupCodeSchema },
    onSubmitInvalid: (): void => feedback.focusFirst((): boolean => true),
    onSubmit: async ({ value }): Promise<void> => {
      await run("verify", () => commands.redeemBackupCode(challenge, BackupCodeSchema.parse(value)));
    },
  });
  const submit = (): void => void form.handleSubmit();

  return (
    <View className="gap-4">
      <form.Field name="code">
        {(field): ReactElement => (
          <Field
            label="Backup code"
            hint="One of the codes you saved when you turned two-factor on."
            error={messageFor(field.state.meta, feedback, "code")}
          >
            <Input
              ref={feedback.inputRef("code")}
              value={field.state.value}
              onChange={(value: string): void => {
                field.handleChange(value);
                feedback.clearField("code");
              }}
              onBlur={field.handleBlur}
              autoCapitalize="characters"
              autoCorrect={false}
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              placeholder="ABCD-1234"
              autoFocus
              returnKeyType="go"
              onSubmitEditing={submit}
              testID="two-factor-backup-code"
            />
          </Field>
        )}
      </form.Field>
      {feedback.formError === null ? null : <Alert tone="error" message={feedback.formError} />}
      <Button
        label={pending === null ? "Verify" : "Verifying…"}
        size="lg"
        loading={pending !== null}
        disabled={pending !== null}
        onPress={submit}
      />
      <TextLink label="Use your authenticator app instead" role="button" onPress={onSwitch} />
    </View>
  );
}
