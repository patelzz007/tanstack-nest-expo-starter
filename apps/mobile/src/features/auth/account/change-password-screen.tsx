// Changing the password: the current one, to prove it is the person, then the new one twice, with its rules under it
// from the start and its meter once something is typed. Once it is changed the screen goes back to the account, and
// the toast says so.
import { type ChangePasswordInput, ChangePasswordSchema } from "@repo/contracts";
import { Alert } from "@repo/ui-native/components/alert";
import { Button } from "@repo/ui-native/components/button";
import { MutedText } from "@repo/ui-native/components/text";
import { TextField } from "@repo/ui-native/components/text-field";
import { revalidateLogic, useForm, useStore } from "@tanstack/react-form";
import { useRouter } from "expo-router";
import { type ReactElement, useCallback } from "react";
import { View } from "react-native";

import { FormScreen } from "../../../components/screen";
import { ScreenTitle } from "../../../components/screen-title";
import { ACCOUNT_PATHS } from "../application/access";
import { useAccountCommands } from "../application/account-commands";
import { DemoBanner } from "../forms/demo-banner";
import { messageFor, useFormFeedback } from "../forms/form-feedback";
import { PasswordRules } from "../forms/password-rules";
import { useAccountResult } from "./use-account-result";

type PasswordField = keyof ChangePasswordInput;

/** The fields in the order they appear, which is the order the focus looks in. */
const FIELDS: readonly PasswordField[] = ["currentPassword", "password", "confirmPassword"];

const EMPTY: ChangePasswordInput = { currentPassword: "", password: "", confirmPassword: "" };

/** The words of each field. */
const LABELS: Readonly<Record<PasswordField, string>> = {
  currentPassword: "Current password",
  password: "New password",
  confirmPassword: "Confirm new password",
};

/** The change-password screen, at /account/password. */
export function ChangePasswordScreen(): ReactElement {
  const router = useRouter();
  const { changePassword } = useAccountCommands();
  const report = useAccountResult();
  const feedback = useFormFeedback(FIELDS);

  const form = useForm({
    defaultValues: EMPTY,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: ChangePasswordSchema },
    onSubmitInvalid: ({ formApi }): void => {
      feedback.focusFirst((name: PasswordField): boolean => Boolean(formApi.getFieldMeta(name)?.errors.length));
    },
    onSubmit: async ({ value }): Promise<void> => {
      feedback.clear();
      report(await changePassword(ChangePasswordSchema.parse(value)), {
        onDone: (): void => router.dismissTo(ACCOUNT_PATHS.profile),
        onError: feedback.show,
      });
    },
  });
  const isSubmitting = useStore(form.store, (state): boolean => state.isSubmitting);
  const submit = useCallback((): void => {
    if (!form.state.isSubmitting) void form.handleSubmit();
  }, [form]);
  /** The keyboard's key on `name`: Next focuses the field after it, and the last one sends the form. */
  const advance = useCallback(
    (name: PasswordField): void => {
      const after = FIELDS.at(FIELDS.indexOf(name) + 1);
      if (after === undefined) submit();
      else feedback.focusFirst((field: PasswordField): boolean => field === after);
    },
    [feedback, submit],
  );

  return (
    <FormScreen testID="change-password">
      <ScreenTitle title="Password" parent={ACCOUNT_PATHS.profile} />
      <DemoBanner />
      <MutedText>Choose a password you do not use anywhere else. Other devices stay signed in.</MutedText>
      <View className="gap-4">
        {feedback.formError === null ? null : <Alert tone="error" message={feedback.formError} />}
        {FIELDS.map((name: PasswordField) => (
          <form.Field key={name} name={name}>
            {({ state, handleChange, handleBlur }) => (
              <View className="gap-3">
                <TextField
                  ref={feedback.inputRef(name)}
                  label={LABELS[name]}
                  value={state.value}
                  onChange={(next: string): void => {
                    feedback.clearField(name);
                    handleChange(next);
                  }}
                  onBlur={handleBlur}
                  error={messageFor(state.meta, feedback, name)}
                  secureTextEntry
                  autoCapitalize="none"
                  autoComplete={name === "currentPassword" ? "current-password" : "new-password"}
                  textContentType={name === "currentPassword" ? "password" : "newPassword"}
                  returnKeyType={name === "confirmPassword" ? "done" : "next"}
                  onSubmitEditing={(): void => advance(name)}
                  testID={`change-password-${name}`}
                />
                {name === "password" ? <PasswordRules title="Strength" password={state.value} /> : null}
              </View>
            )}
          </form.Field>
        ))}
        <Button label={isSubmitting ? "Changing…" : "Change password"} loading={isSubmitting} onPress={submit} />
      </View>
    </FormScreen>
  );
}
