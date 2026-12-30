// The forgot-password form: an email address and "Send reset link". The answer is the same whether or not the address
// has an account, so the next step is always "check your email" (or too many tries). Presentation only: the action comes
// in, the step goes out through `onNextStep`.
import { type ForgotPasswordInput, ForgotPasswordSchema } from "@repo/contracts";
import { FieldGroup } from "@repo/ui/components/field";
import { FormShell } from "@repo/ui/components/form-shell";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import type { JSX } from "react";

import type { AuthStep } from "../application/auth-step";
import { useAuthCommand } from "./auth-command";
import { useFormFeedback } from "./form-feedback";
import { TextField } from "./text-field";

/** What the forgot-password form can ask the app to do. */
export interface ForgotPasswordActions {
  readonly requestPasswordReset: (input: ForgotPasswordInput) => Promise<AuthStep>;
}

/** The form's own words. */
export interface ForgotPasswordFormCopy {
  readonly email: string;
  readonly emailPlaceholder: string;
  readonly submit: string;
  readonly submitting: string;
}

export const FORGOT_PASSWORD_FORM_COPY: ForgotPasswordFormCopy = {
  email: "Email",
  emailPlaceholder: "name@example.com",
  submit: "Send reset link",
  submitting: "Sending…",
};

export interface ForgotPasswordFormProps {
  readonly actions: ForgotPasswordActions;
  /** `checkEmail`, which the app shows in place of the form. */
  readonly onNextStep: (step: AuthStep) => void;
  /** The address to start with, such as the one typed on the sign-in page. */
  readonly defaultEmail?: string;
  readonly copy?: Partial<ForgotPasswordFormCopy>;
}

type ForgotPasswordField = "email";
const FIELDS: readonly ForgotPasswordField[] = ["email"];

/** Asks for a link to reset the password of an address. */
export function ForgotPasswordForm({ actions, onNextStep, defaultEmail = "", copy }: ForgotPasswordFormProps): JSX.Element {
  const text: ForgotPasswordFormCopy = { ...FORGOT_PASSWORD_FORM_COPY, ...copy };
  const feedback = useFormFeedback(FIELDS);
  const { pending, run } = useAuthCommand<"send">(feedback, onNextStep);

  const form = useForm({
    defaultValues: { email: defaultEmail },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: ForgotPasswordSchema },
    onSubmitInvalid: ({ formApi }): void =>
      feedback.focusFirst((name: ForgotPasswordField): boolean => Boolean(formApi.getFieldMeta(name)?.errors.length)),
    onSubmit: async ({ value }): Promise<void> => {
      await run("send", () => actions.requestPasswordReset(ForgotPasswordSchema.parse(value)));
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
      <FieldGroup className="pb-3">
        <form.Field name="email">
          {(field): JSX.Element => (
            <TextField
              ref={feedback.inputRef("email")}
              label={text.email}
              name="email"
              type="text"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              placeholder={text.emailPlaceholder}
              value={field.state.value}
              errors={[...field.state.meta.errors, ...feedback.fieldErrors("email")]}
              onBlur={field.handleBlur}
              onChange={(event): void => {
                field.handleChange(event.target.value);
                feedback.clearField("email");
              }}
            />
          )}
        </form.Field>
      </FieldGroup>
    </FormShell>
  );
}
