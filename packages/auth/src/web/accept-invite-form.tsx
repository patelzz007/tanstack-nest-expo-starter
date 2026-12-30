// Accepting an invitation to admin: the invited address, shown and fixed, then a name and a new password typed twice. The
// app looks the invitation up (a query) and binds its token into the action (a command); an expired invitation is the
// app's to show, before or after sending. Signing in follows at once (`go`, or `twoFactor`).
import { type AcceptInviteInput, AcceptInviteSchema, type Email } from "@repo/contracts";
import { FieldGroup } from "@repo/ui/components/field";
import { FormShell } from "@repo/ui/components/form-shell";
import { PasswordField } from "@repo/ui/components/password-field";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import type { JSX } from "react";

import type { AuthStep } from "../application/auth-step";
import { useAuthCommand } from "./auth-command";
import { useFormFeedback } from "./form-feedback";
import { NewPasswordField } from "./new-password-field";
import { TextField } from "./text-field";

/** What the accept-invitation form can ask the app to do; the invitation's token is already bound in. */
export interface AcceptInviteActions {
  readonly acceptInvite: (input: AcceptInviteInput) => Promise<AuthStep>;
}

/** The form's own words. */
export interface AcceptInviteFormCopy {
  readonly email: string;
  readonly name: string;
  readonly password: string;
  readonly passwordStrength: string;
  readonly confirmPassword: string;
  readonly submit: string;
  readonly submitting: string;
}

export const ACCEPT_INVITE_FORM_COPY: AcceptInviteFormCopy = {
  email: "Email",
  name: "Full name",
  password: "Password",
  passwordStrength: "Password strength",
  confirmPassword: "Confirm password",
  submit: "Accept invitation",
  submitting: "Accepting…",
};

export interface AcceptInviteFormProps {
  readonly actions: AcceptInviteActions;
  /** `go` or `twoFactor` once accepted, or `linkExpired` when the invitation has expired meanwhile. */
  readonly onNextStep: (step: AuthStep) => void;
  /** The address the invitation was sent to, which the account will have. */
  readonly email: Email;
  readonly copy?: Partial<AcceptInviteFormCopy>;
}

type AcceptInviteField = "name" | "password" | "confirmPassword";
const FIELDS: readonly AcceptInviteField[] = ["name", "password", "confirmPassword"];

/** Creates an invited admin's account. */
export function AcceptInviteForm({ actions, onNextStep, email, copy }: AcceptInviteFormProps): JSX.Element {
  const text: AcceptInviteFormCopy = { ...ACCEPT_INVITE_FORM_COPY, ...copy };
  const feedback = useFormFeedback(FIELDS);
  const { pending, run } = useAuthCommand<"accept">(feedback, onNextStep);

  const form = useForm({
    defaultValues: { name: "", password: "", confirmPassword: "" },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: AcceptInviteSchema },
    onSubmitInvalid: ({ formApi }): void =>
      feedback.focusFirst((name: AcceptInviteField): boolean => Boolean(formApi.getFieldMeta(name)?.errors.length)),
    onSubmit: async ({ value }): Promise<void> => {
      await run("accept", () => actions.acceptInvite(AcceptInviteSchema.parse(value)));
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
        {/* Read only, and sent with the form, so that a password manager saves the new password under it. */}
        <TextField label={text.email} name="email" autoComplete="username" value={email} readOnly className="bg-muted" />
        <form.Field name="name">
          {(field): JSX.Element => (
            <TextField
              ref={feedback.inputRef("name")}
              label={text.name}
              name="name"
              autoComplete="name"
              value={field.state.value}
              errors={[...field.state.meta.errors, ...feedback.fieldErrors("name")]}
              onBlur={field.handleBlur}
              onChange={(event): void => {
                field.handleChange(event.target.value);
                feedback.clearField("name");
              }}
            />
          )}
        </form.Field>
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
