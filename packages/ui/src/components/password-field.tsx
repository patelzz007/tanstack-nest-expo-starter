"use client";

// A password field as the auth forms need it, eight times over: a persistent label (with room for an action such as
// "Forgot password?" at the end of its row), the kit's PasswordInput, an optional description under it (a hint or a
// strength meter) and the field's error. It wires what is easy to get wrong by hand: the label's `for`, `aria-invalid`, and
// `aria-describedby` pointing at the description and at the error only while there is one. It holds no copy and no rules.
import { Field, FieldError, FieldLabel } from "@repo/ui/components/field";
import { PasswordInput, type PasswordInputProps } from "@repo/ui/components/password-input";
import * as React from "react";

/** One error from a form library: TanStack Form and Standard Schema validators give `{ message }`. */
export interface PasswordFieldError {
  readonly message?: string;
}

export interface PasswordFieldProps extends Omit<PasswordInputProps, "label" | "aria-invalid"> {
  /** The field's visible label, such as "Password". */
  readonly label: string;
  /** Something at the end of the label's row, such as a "Forgot password?" link. */
  readonly labelAction?: React.ReactNode;
  /** Under the input, and read as its description: a hint, or a strength meter. */
  readonly description?: React.ReactNode;
  /** What is wrong with the value. The field is invalid while one of them has a message. */
  readonly errors?: readonly (PasswordFieldError | undefined)[];
  /** Classes for the field around the input (`className` styles the input's box). */
  readonly fieldClassName?: string;
}

/** Whether any of `errors` says something. */
function hasMessage(errors: readonly (PasswordFieldError | undefined)[]): boolean {
  return errors.some((error: PasswordFieldError | undefined): boolean => Boolean(error?.message));
}

/**
 * A labelled password input with its description and error. The ref and every input attribute (`name`, `value`,
 * `onChange`, `onBlur`, `autoComplete="current-password"` or `"new-password"`, …) go to the input itself.
 */
export const PasswordField = React.forwardRef<HTMLInputElement, PasswordFieldProps>(function PasswordField(
  { label, labelAction, description, errors = [], fieldClassName, id, "aria-describedby": describedBy, ...props },
  ref,
): React.JSX.Element {
  const generatedId = React.useId();
  const inputId = id ?? generatedId;
  const descriptionId = `${inputId}-description`;
  const errorId = `${inputId}-error`;
  const invalid = hasMessage(errors);
  const describedByIds = [
    describedBy,
    description === undefined ? undefined : descriptionId,
    invalid ? errorId : undefined,
  ].filter((part: string | undefined): part is string => part !== undefined);

  const fieldLabel = <FieldLabel htmlFor={inputId}>{label}</FieldLabel>;

  return (
    <Field data-slot="password-field" data-invalid={invalid} className={fieldClassName}>
      {labelAction === undefined ? (
        fieldLabel
      ) : (
        <div className="flex items-center justify-between gap-3">
          {fieldLabel}
          {labelAction}
        </div>
      )}
      <PasswordInput
        ref={ref}
        id={inputId}
        aria-invalid={invalid}
        aria-describedby={describedByIds.length > 0 ? describedByIds.join(" ") : undefined}
        {...props}
      />
      {description === undefined ? null : (
        <div id={descriptionId} data-slot="password-field-description">
          {description}
        </div>
      )}
      <FieldError id={errorId} errors={[...errors]} />
    </Field>
  );
});
