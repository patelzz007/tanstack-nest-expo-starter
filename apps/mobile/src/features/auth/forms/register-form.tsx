// The register form of the phone: full name, email, a new password with its strength meter, and the terms, then
// "Create account" and the providers. Registering answers the same for an address that has an account already (its
// owner is told by email), so the form never says whether one exists. Errors appear beside their field, focus moves to
// the first wrong one, and what was typed stays.
import { type AuthProvider, RegisterSchema } from "@repo/contracts";
import { Alert } from "@repo/ui-native/components/alert";
import { Button } from "@repo/ui-native/components/button";
import { Checkbox } from "@repo/ui-native/components/checkbox";
import { Field } from "@repo/ui-native/components/field";
import { ProviderButtons } from "@repo/ui-native/components/provider-buttons";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import { type ReactElement, useRef } from "react";
import { View } from "react-native";

import { useSignInCommands } from "../application/auth-commands";
import { AUTH_PROVIDERS } from "../application/auth-display";
import { type NextStep, useAuthCommand } from "./auth-command";
import { EmailField, NameField } from "./auth-fields";
import { messageFor, useFormFeedback } from "./form-feedback";
import { NewPasswordField } from "./new-password-field";

export interface RegisterFormProps {
  /**
   * Every step but `error`: `verifyEmail` once registered, or what a provider answers. `name` is the one typed, which
   * the demo's emailed link carries so the new account is named as typed.
   */
  readonly onNextStep: (step: NextStep, name: string) => void;
}

type RegisterField = "name" | "email" | "password" | "acceptTerms";
const FIELDS: readonly RegisterField[] = ["name", "email", "password", "acceptTerms"];

type Pending = { readonly action: "register" } | { readonly action: "provider"; readonly provider: AuthProvider };

/** The values as typed; the box starts unticked, which the schema refuses. */
interface RegisterValues {
  readonly name: string;
  readonly email: string;
  readonly password: string;
  readonly acceptTerms: boolean;
}

const EMPTY: RegisterValues = { name: "", email: "", password: "", acceptTerms: false };

/** Creates an account, or continues with a provider. */
export function RegisterForm({ onNextStep }: RegisterFormProps): ReactElement {
  const commands = useSignInCommands();
  const feedback = useFormFeedback(FIELDS);
  // The name sent, for the step that follows it.
  const sentName = useRef("");
  const { pending, run } = useAuthCommand<Pending>(feedback, (step: NextStep): void => onNextStep(step, sentName.current));
  const form = useForm({
    defaultValues: EMPTY,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: RegisterSchema },
    onSubmitInvalid: ({ formApi }): void =>
      feedback.focusFirst((name: RegisterField): boolean => Boolean(formApi.getFieldMeta(name)?.errors.length)),
    onSubmit: async ({ value }): Promise<void> => {
      const input = RegisterSchema.parse(value);
      sentName.current = input.name;
      await run({ action: "register" }, () => commands.register(input));
    },
  });

  const submit = (): void => void form.handleSubmit();
  /** Moves the keyboard on to the next field. */
  const focusOn =
    (next: RegisterField): (() => void) =>
    (): void =>
      feedback.focusFirst((name): boolean => name === next);

  return (
    <View className="gap-4">
      <form.Field name="name">
        {(field): ReactElement => (
          <NameField
            label="Full name"
            inputRef={feedback.inputRef("name")}
            value={field.state.value}
            error={messageFor(field.state.meta, feedback, "name")}
            onBlur={field.handleBlur}
            onChange={(value: string): void => {
              field.handleChange(value);
              feedback.clearField("name");
            }}
            returnKeyType="next"
            onSubmitEditing={focusOn("email")}
            testID="register-name"
          />
        )}
      </form.Field>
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
            onSubmitEditing={focusOn("password")}
            testID="register-email"
          />
        )}
      </form.Field>
      <form.Field name="password">
        {(field): ReactElement => (
          <NewPasswordField
            label="Password"
            inputRef={feedback.inputRef("password")}
            value={field.state.value}
            error={messageFor(field.state.meta, feedback, "password")}
            onBlur={field.handleBlur}
            onChange={(value: string): void => {
              field.handleChange(value);
              feedback.clearField("password");
            }}
            testID="register-password"
          />
        )}
      </form.Field>
      <form.Field name="acceptTerms">
        {(field): ReactElement => {
          const error = messageFor(field.state.meta, feedback, "acceptTerms");
          return (
            <Field error={error}>
              <Checkbox
                label="I accept the terms and privacy policy"
                checked={field.state.value}
                invalid={error !== undefined}
                onChange={(checked: boolean): void => {
                  field.handleChange(checked);
                  feedback.clearField("acceptTerms");
                }}
              />
            </Field>
          );
        }}
      </form.Field>
      {feedback.formError === null ? null : <Alert tone="error" message={feedback.formError} />}
      <Button
        label={pending?.action === "register" ? "Creating account…" : "Create account"}
        size="lg"
        loading={pending?.action === "register"}
        disabled={pending !== null}
        onPress={submit}
      />
      <ProviderButtons
        label="Or continue with"
        providers={AUTH_PROVIDERS}
        pendingId={pending?.action === "provider" ? pending.provider : null}
        disabled={pending !== null}
        onSelect={(provider: AuthProvider): void =>
          void run({ action: "provider", provider }, () => commands.signInWithProvider(provider))
        }
        testID="register-provider"
      />
    </View>
  );
}
