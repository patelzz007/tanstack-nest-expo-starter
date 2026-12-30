// Changing the password on the account page: the current one proves who is asking, the new one shows how strong it is
// while it is typed, and typing it again catches a slip. A wrong current password is said beside that field.
import { ChangePasswordSchema, type ChangePasswordInput } from "@repo/contracts";
import { Button } from "@repo/ui/components/button";
import { PasswordField } from "@repo/ui/components/password-field";
import { PasswordStrengthMeter } from "@repo/ui/components/password-strength-meter";
import { revalidateLogic, useForm, useStore } from "@tanstack/react-form";
import { type JSX, useState } from "react";

import { type PasswordStrengthLevel, passwordStrength } from "../application/password-strength";
import { type AccountCommand, AccountSection, FormAlert, isFieldInvalid, settle, StatusMessage } from "./account-parts";
import { useFormFeedback } from "./form-feedback";

/** The words of the change-password form. */
export interface ChangePasswordFormLabels {
  readonly title: string;
  readonly description: string;
  readonly currentPassword: string;
  readonly password: string;
  readonly confirmPassword: string;
  /** The strength meter's heading. */
  readonly strength: string;
  readonly submit: string;
  readonly pending: string;
}

/** The change-password form's words in English. */
export const CHANGE_PASSWORD_FORM_LABELS: ChangePasswordFormLabels = {
  title: "Password",
  description: "Choose a new password. You stay signed in here.",
  currentPassword: "Current password",
  password: "New password",
  confirmPassword: "Confirm new password",
  strength: "Password strength",
  submit: "Change password",
  pending: "Changing password…",
};

export interface ChangePasswordFormProps {
  /** `changePassword` from `@repo/auth`, with the app's gateway. */
  readonly changePassword: AccountCommand<ChangePasswordInput, undefined>;
  /** After the password is changed. */
  readonly onDone?: () => void;
  /** The session ended meanwhile: the app sends the person to sign in, with this message. */
  readonly onSignedOut: (message: string) => void;
  readonly labels?: Partial<ChangePasswordFormLabels>;
}

type PasswordFormField = keyof ChangePasswordInput;

/** The fields in the order they appear, which is the order the focus looks in. */
const FIELDS: readonly PasswordFormField[] = ["currentPassword", "password", "confirmPassword"];

const EMPTY: ChangePasswordInput = { currentPassword: "", password: "", confirmPassword: "" };

/** The meter's score, 1 to 4, for each level; it picks the colour and the icon. */
const METER_SCORES: Readonly<Record<PasswordStrengthLevel, number>> = { weak: 1, fair: 2, good: 3, strong: 4 };

/** The strength meter for a new password as it is typed: a bar, a word and the rules it meets. */
function StrengthMeter({ password, title }: { readonly password: string; readonly title: string }): JSX.Element {
  const strength = passwordStrength(password);
  return (
    <PasswordStrengthMeter
      className="mt-1"
      score={METER_SCORES[strength.level]}
      label={strength.label}
      percent={strength.percent}
      criteria={strength.checks.map(({ label, isMet }) => ({ label, met: isMet }))}
      labels={{ title }}
    />
  );
}

/** Changes the password. Errors appear when the form is sent, then while typing; the fields empty once it is done. */
export function ChangePasswordForm({ changePassword, onDone, onSignedOut, labels }: ChangePasswordFormProps): JSX.Element {
  const text: ChangePasswordFormLabels = { ...CHANGE_PASSWORD_FORM_LABELS, ...labels };
  const feedback = useFormFeedback(FIELDS);
  const [status, setStatus] = useState<string | null>(null);

  const form = useForm({
    defaultValues: EMPTY,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: ChangePasswordSchema },
    onSubmitInvalid: ({ formApi }): void => {
      feedback.focusFirst((name: PasswordFormField): boolean => isFieldInvalid(formApi.getFieldMeta(name)));
    },
    onSubmit: async ({ value, formApi }): Promise<void> => {
      feedback.clear();
      setStatus(null);
      settle(await changePassword(ChangePasswordSchema.parse(value)), {
        onDone: (_value: undefined, message: string): void => {
          formApi.reset();
          setStatus(message);
          onDone?.();
        },
        onError: feedback.show,
        onSignedOut,
      });
    },
  });
  const isSubmitting = useStore(form.store, (state): boolean => state.isSubmitting);

  return (
    <AccountSection title={text.title} description={text.description}>
      <FormAlert message={feedback.formError} />
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(event): void => {
          event.preventDefault();
          // Enter in a field while a change is on its way sends nothing more.
          if (!form.state.isSubmitting) void form.handleSubmit();
        }}
      >
        <form.Field name="currentPassword">
          {({ state, handleChange, handleBlur }): JSX.Element => (
            <PasswordField
              ref={feedback.inputRef("currentPassword")}
              label={text.currentPassword}
              name="currentPassword"
              autoComplete="current-password"
              value={state.value}
              errors={[...state.meta.errors, ...feedback.fieldErrors("currentPassword")]}
              onBlur={handleBlur}
              onChange={(event): void => {
                feedback.clearField("currentPassword");
                handleChange(event.target.value);
              }}
            />
          )}
        </form.Field>
        <form.Field name="password">
          {({ state, handleChange, handleBlur }): JSX.Element => (
            <PasswordField
              ref={feedback.inputRef("password")}
              label={text.password}
              name="password"
              autoComplete="new-password"
              value={state.value}
              // Nothing to measure, and nothing to read out, until something is typed.
              description={state.value === "" ? undefined : <StrengthMeter password={state.value} title={text.strength} />}
              errors={state.meta.errors}
              onBlur={handleBlur}
              onChange={(event): void => handleChange(event.target.value)}
            />
          )}
        </form.Field>
        <form.Field name="confirmPassword">
          {({ state, handleChange, handleBlur }): JSX.Element => (
            <PasswordField
              ref={feedback.inputRef("confirmPassword")}
              label={text.confirmPassword}
              name="confirmPassword"
              autoComplete="new-password"
              value={state.value}
              errors={state.meta.errors}
              onBlur={handleBlur}
              onChange={(event): void => handleChange(event.target.value)}
            />
          )}
        </form.Field>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" loading={isSubmitting}>
            {isSubmitting ? text.pending : text.submit}
          </Button>
          <StatusMessage message={status} />
        </div>
      </form>
    </AccountSection>
  );
}
