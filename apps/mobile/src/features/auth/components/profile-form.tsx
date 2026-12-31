// The profile on the account screen: the name, and the email address used to sign in. A new address does not replace
// the old one at once: the person must open the link sent to it first, so the form goes back to the address in use and
// the toast says where the link went.
import { ProfileSchema, type ProfileInput, type Session } from "@repo/contracts";
import { Alert } from "@repo/ui-native/components/alert";
import { Button } from "@repo/ui-native/components/button";
import { Card } from "@repo/ui-native/components/card";
import { TextField } from "@repo/ui-native/components/text-field";
import { revalidateLogic, useForm, useStore } from "@tanstack/react-form";
import { type ReactElement, useCallback } from "react";
import { View } from "react-native";

import { useAccountCommands } from "../application/account-commands";
import { useAccountResult } from "../hooks/use-account-result";
import { messageFor, useFormFeedback } from "../hooks/use-form-feedback";
import { useSignedInSession } from "./signed-in-session";

type ProfileField = keyof ProfileInput;

/** The fields in the order they appear, which is the order the focus looks in. */
const FIELDS: readonly ProfileField[] = ["name", "email"];

/** Changes the name and the email address. Errors appear when the form is sent, then while typing. */
export function ProfileForm(): ReactElement {
  const { user } = useSignedInSession();
  const { updateProfile } = useAccountCommands();
  const report = useAccountResult();
  const feedback = useFormFeedback(FIELDS);

  const form = useForm({
    defaultValues: { name: user.name, email: user.email },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: ProfileSchema },
    onSubmitInvalid: ({ formApi }): void => {
      feedback.focusFirst((name: ProfileField): boolean => Boolean(formApi.getFieldMeta(name)?.errors.length));
    },
    onSubmit: async ({ value, formApi }): Promise<void> => {
      feedback.clear();
      report(await updateProfile(ProfileSchema.parse(value)), {
        // The address in use: a new one only takes over once its link is opened.
        onDone: ({ user: saved }: Session): void => formApi.reset({ name: saved.name, email: saved.email }),
        onError: feedback.show,
      });
    },
  });
  const isSubmitting = useStore(form.store, (state): boolean => state.isSubmitting);
  const submit = useCallback((): void => {
    // A second press while a save is on its way sends nothing more.
    if (!form.state.isSubmitting) void form.handleSubmit();
  }, [form]);

  return (
    <Card title="Profile" description="Your name, and the email address you sign in with." testID="profile">
      <View className="gap-4">
        {feedback.formError === null ? null : <Alert tone="error" message={feedback.formError} />}
        <form.Field name="name">
          {({ state, handleChange, handleBlur }) => (
            <TextField
              ref={feedback.inputRef("name")}
              label="Full name"
              value={state.value}
              onChange={(next: string): void => {
                feedback.clearField("name");
                handleChange(next);
              }}
              onBlur={handleBlur}
              error={messageFor(state.meta, feedback, "name")}
              autoComplete="name"
              textContentType="name"
              returnKeyType="next"
              onSubmitEditing={(): void => feedback.focusFirst((field: ProfileField): boolean => field === "email")}
              testID="profile-name"
            />
          )}
        </form.Field>
        <form.Field name="email">
          {({ state, handleChange, handleBlur }) => (
            <TextField
              ref={feedback.inputRef("email")}
              label="Email"
              hint="A new address takes effect once you open the link we send to it."
              value={state.value}
              onChange={(next: string): void => {
                feedback.clearField("email");
                handleChange(next);
              }}
              onBlur={handleBlur}
              error={messageFor(state.meta, feedback, "email")}
              autoCapitalize="none"
              autoComplete="email"
              autoCorrect={false}
              keyboardType="email-address"
              textContentType="emailAddress"
              returnKeyType="done"
              onSubmitEditing={submit}
              testID="profile-email"
            />
          )}
        </form.Field>
        <Button
          label={isSubmitting ? "Saving…" : "Save changes"}
          loading={isSubmitting}
          onPress={submit}
          className="self-start"
        />
      </View>
    </Card>
  );
}
