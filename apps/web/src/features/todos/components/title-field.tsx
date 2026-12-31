import { Field, FieldError, FieldLabel } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import { type JSX, type Ref, useId } from "react";

interface TitleFieldProps {
  readonly label: string;
  readonly value: string;
  readonly errors: ({ message?: string } | undefined)[];
  readonly inputRef: Ref<HTMLInputElement>;
  readonly onChange: (value: string) => void;
}

/** The title of a todo, with its label and what is wrong with it. */
export function TitleField({ label, value, errors, inputRef, onChange }: TitleFieldProps): JSX.Element {
  const id = useId();
  const isInvalid = errors.length > 0;

  return (
    <Field data-invalid={isInvalid} className="gap-2">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        ref={inputRef}
        id={id}
        value={value}
        autoComplete="off"
        aria-invalid={isInvalid}
        aria-describedby={`${id}-error`}
        onChange={(event): void => onChange(event.target.value)}
      />
      <FieldError id={`${id}-error`} errors={errors} />
    </Field>
  );
}
