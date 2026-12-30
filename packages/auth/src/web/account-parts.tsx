// What the account forms and settings share beyond `useFormFeedback`: the command types the app hands in, how a result is
// told apart, the section each one sits in, a labelled text field, the polite status line and the alert above a form.
// Nothing here knows a route or a gateway: the app binds the commands and decides where a person goes next.
import { Alert, AlertDescription } from "@repo/ui/components/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/components/card";
import { Field, FieldDescription, FieldError, FieldLabel } from "@repo/ui/components/field";
import { Input, type InputProps } from "@repo/ui/components/input";
import { forwardRef, type JSX, type ReactNode, useId } from "react";

import type { AccountResult } from "../application/account";
import type { SubmitError } from "./form-feedback";

/** An account command with the gateway already bound by the app: the form gives the input and shows the result. */
export type AccountCommand<TInput, TValue> = (input: TInput) => Promise<AccountResult<TValue>>;

/** An account command that needs no input, such as signing out everywhere. */
export type AccountAction<TValue> = () => Promise<AccountResult<TValue>>;

/** What a form does with each kind of result. */
export interface ResultHandlers<TValue> {
  readonly onDone: (value: TValue, message: string) => void;
  readonly onError: (error: SubmitError) => void;
  readonly onSignedOut: (message: string) => void;
}

/** Hands a result to the handler for its kind. */
export function settle<TValue>(result: AccountResult<TValue>, handlers: ResultHandlers<TValue>): void {
  switch (result.kind) {
    case "done": {
      handlers.onDone(result.value, result.message);
      return;
    }
    case "error": {
      handlers.onError(result);
      return;
    }
    case "signedOut": {
      handlers.onSignedOut(result.message);
    }
  }
}

/** What `formApi.getFieldMeta(name)` gives, as far as telling an invalid field goes. */
export interface FieldMetaErrors {
  readonly errors: { readonly length: number };
}

/** Whether a field holds an error after validation, for `focusFirst`. A field that is not drawn holds none. */
export function isFieldInvalid(meta: FieldMetaErrors | undefined): boolean {
  return meta !== undefined && meta.errors.length > 0;
}

/** One error as TanStack Form and the kit's fields carry it. */
export interface FieldIssue {
  readonly message?: string;
}

/** Whether some error has something to say. */
function hasIssue(errors: readonly (FieldIssue | undefined)[]): boolean {
  return errors.some((error: FieldIssue | undefined): boolean => Boolean(error?.message));
}

export interface TextFieldProps extends Omit<InputProps, "label" | "aria-invalid" | "aria-describedby"> {
  readonly label: string;
  /** Under the input, and read as its description. */
  readonly description?: string;
  readonly errors: readonly (FieldIssue | undefined)[];
}

/** A labelled text input with its hint and what is wrong with it, wired the way `PasswordField` wires a password. */
export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, description, errors, id, ...props },
  ref,
): JSX.Element {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const descriptionId = `${inputId}-description`;
  const errorId = `${inputId}-error`;
  const isInvalid = hasIssue(errors);
  const describedBy = [description === undefined ? undefined : descriptionId, isInvalid ? errorId : undefined].filter(
    (part: string | undefined): part is string => part !== undefined,
  );

  return (
    <Field data-invalid={isInvalid}>
      <FieldLabel htmlFor={inputId}>{label}</FieldLabel>
      <Input
        ref={ref}
        id={inputId}
        aria-invalid={isInvalid}
        aria-describedby={describedBy.length > 0 ? describedBy.join(" ") : undefined}
        {...props}
      />
      {description === undefined ? null : <FieldDescription id={descriptionId}>{description}</FieldDescription>}
      <FieldError id={errorId} errors={[...errors]} />
    </Field>
  );
});

interface AccountSectionProps {
  readonly title: string;
  readonly description: ReactNode;
  readonly children: ReactNode;
}

/** One part of the account pages: a card named by its heading, with what it is for under the heading. */
export function AccountSection({ title, description, children }: AccountSectionProps): JSX.Element {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId}>
      <Card>
        <CardHeader>
          <CardTitle>
            <h2 id={headingId} className="text-base font-semibold">
              {title}
            </h2>
          </CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">{children}</CardContent>
      </Card>
    </section>
  );
}

/**
 * The line that says a command worked. It is always in the page, empty until then, so that screen readers announce the
 * message politely when it appears rather than missing a region that was just added.
 */
export function StatusMessage({ message }: { readonly message: string | null }): JSX.Element {
  return (
    <p role="status" className="text-sm text-muted-foreground">
      {message}
    </p>
  );
}

/** What went wrong with a command when it does not belong to one field. Nothing while there is nothing to say. */
export function FormAlert({ message }: { readonly message: string | null }): JSX.Element | null {
  if (message === null) return null;
  return (
    <Alert variant="destructive">
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}
