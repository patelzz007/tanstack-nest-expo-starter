// A labelled text input with its hint and error, as the auth forms need it for an email address or a name: the same
// wiring as PasswordField in @repo/ui (the label's `for`, `aria-invalid`, and `aria-describedby` pointing at the hint and
// at the error only while there is one), for a plain Input. It holds no copy.
import { Field, FieldDescription, FieldError, FieldLabel } from "@repo/ui/components/field";
import { Input, type InputProps } from "@repo/ui/components/input";
import { forwardRef, type JSX, useId } from "react";

/** One error from a form library or a command; the field is invalid while one has a message. */
export interface TextFieldError {
  readonly message?: string;
}

export interface TextFieldProps extends Omit<InputProps, "aria-invalid" | "aria-describedby"> {
  /** The visible label, such as "Email". */
  readonly label: string;
  /** A hint under the input, read as its description, such as what changing the address involves. */
  readonly description?: string;
  /** What is wrong with the value. */
  readonly errors?: readonly (TextFieldError | undefined)[];
}

/** Whether any of `errors` says something. */
function hasMessage(errors: readonly (TextFieldError | undefined)[]): boolean {
  return errors.some((error: TextFieldError | undefined): boolean => Boolean(error?.message));
}

/** A labelled input, its hint and its error. The ref and every input attribute (`type`, `autoComplete`, …) go to the input. */
export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, description, errors = [], id, ...props },
  ref,
): JSX.Element {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const descriptionId = `${inputId}-description`;
  const errorId = `${inputId}-error`;
  const invalid = hasMessage(errors);
  const describedBy = [description === undefined ? undefined : descriptionId, invalid ? errorId : undefined]
    .filter((part: string | undefined): part is string => part !== undefined)
    .join(" ");

  return (
    <Field data-invalid={invalid}>
      <FieldLabel htmlFor={inputId}>{label}</FieldLabel>
      <Input ref={ref} id={inputId} aria-invalid={invalid} aria-describedby={describedBy || undefined} {...props} />
      {description === undefined ? null : <FieldDescription id={descriptionId}>{description}</FieldDescription>}
      <FieldError id={errorId} errors={[...errors]} />
    </Field>
  );
});
