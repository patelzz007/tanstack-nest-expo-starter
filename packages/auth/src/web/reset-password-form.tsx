// The reset-password form, opened from the emailed link: a new password with its strength meter, typed twice. The app
// binds the link's token into the action, so the form sees only what is typed. After it, the step is `signIn` (with
// "Your password is changed") or `linkExpired`; the app shows either.
import { type ResetPasswordInput, ResetPasswordSchema } from "@repo/contracts";
import { FieldGroup } from "@repo/ui/components/field";
import { FormShell } from "@repo/ui/components/form-shell";
import { PasswordField } from "@repo/ui/components/password-field";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import type { JSX } from "react";

import type { AuthStep } from "../application/auth-step";
import { useAuthCommand } from "./auth-command";
import { useFormFeedback } from "./form-feedback";
import { NewPasswordField } from "./new-password-field";

/** What the reset-password form can ask the app to do; the token from the link is already bound in. */
export interface ResetPasswordActions {
  readonly resetPassword: (input: ResetPasswordInput) => Promise<AuthStep>;
}

/** The form's own words. */
export interface ResetPasswordFormCopy {
  readonly password: string;
  readonly passwordStrength: string;
  readonly confirmPassword: string;
  readonly submit: string;
  readonly submitting: string;
}

export const RESET_PASSWORD_FORM_COPY: ResetPasswordFormCopy = {
  password: "New password",
  passwordStrength: "Password strength",
  confirmPassword: "Confirm new password",
  submit: "Save password",
  submitting: "Saving…",
};

export interface ResetPasswordFormProps {
  readonly actions: ResetPasswordActions;
  /** `signIn` once the password is changed, or `linkExpired`. */
  readonly onNextStep: (step: AuthStep) => void;
  readonly copy?: Partial<ResetPasswordFormCopy>;
}

type ResetPasswordField = "password" | "confirmPassword";
const FIELDS: readonly ResetPasswordField[] = ["password", "confirmPassword"];

/** Sets a new password from a reset link. */
export function ResetPasswordForm({ actions, onNextStep, copy }: ResetPasswordFormProps): JSX.Element {
  const text: ResetPasswordFormCopy = { ...RESET_PASSWORD_FORM_COPY, ...copy };
  const feedback = useFormFeedback(FIELDS);
  const { pending, run } = useAuthCommand<"save">(feedback, onNextStep);

  const form = useForm({
    defaultValues: { password: "", confirmPassword: "" },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: ResetPasswordSchema },
    onSubmitInvalid: ({ formApi }): void =>
      feedback.focusFirst((name: ResetPasswordField): boolean => Boolean(formApi.getFieldMeta(name)?.errors.length)),
    onSubmit: async ({ value }): Promise<void> => {
      await run("save", () => actions.resetPassword(ResetPasswordSchema.parse(value)));
    },
  });

  return (
    <FormShell
      error={feedback.formError}
      isLoading={pending !== null}
      submitLabel={text.submit}
      loadingLabel={text.submitting}
      submitClassName="h-11 text-base"
      onSubmit={(event): void => {
        event.preventDefault();
        if (form.state.isSubmitting) return;
        void form.handleSubmit();
      }}
    >
      <FieldGroup className="gap-5">
        <form.Field name="password">
          {(field): JSX.Element => (
            <NewPasswordField
              ref={feedback.inputRef("password")}
              label={text.password}
              meterTitle={text.passwordStrength}
              name="password"
              value={field.state.value}
              errors={[...field.state.meta.errors, ...feedback.fieldErrors("password")]}
              onBlur={field.handleBlur}
              onChange={(event): void => {
                field.handleChange(event.target.value);
                feedback.clearField("password");
              }}
            />
          )}
        </form.Field>
        <form.Field name="confirmPassword">
          {(field): JSX.Element => (
            <PasswordField
              ref={feedback.inputRef("confirmPassword")}
              label={text.confirmPassword}
              name="confirmPassword"
              autoComplete="new-password"
              value={field.state.value}
              errors={[...field.state.meta.errors, ...feedback.fieldErrors("confirmPassword")]}
              onBlur={field.handleBlur}
              onChange={(event): void => {
                field.handleChange(event.target.value);
                feedback.clearField("confirmPassword");
              }}
            />
          )}
        </form.Field>
      </FieldGroup>
    </FormShell>
  );
}
