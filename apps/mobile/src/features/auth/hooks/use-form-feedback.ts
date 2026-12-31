// Where a person's attention goes after they send a form on the phone: to the first field that is wrong, and to what
// the server answered. TanStack Form owns what is typed and its validation; this owns the two things it does not: the
// inputs to focus (which opens the keyboard, and the auth sheet then scrolls the field above it), and the message a
// command answered with, beside its field or above the form's button. Every auth and account form of the app uses it,
// so they all behave alike. It knows no form and no copy.
import { type RefCallback, useCallback, useMemo, useRef, useState } from "react";

/** What a form can focus: a `TextInput`, or a kit control that passes its ref on to one. */
export interface Focusable {
  focus(): void;
}

/** What a command answered when it failed: beside `field` if the form has that field, otherwise for the whole form. */
export interface SubmitError {
  readonly message: string;
  readonly field?: string | undefined;
}

/** The messages a form shows after a command, and the focus that goes with them. */
export interface FormFeedback<TField extends string> {
  /** The ref for the input of `field`, so it can be focused. The same callback every time for one field. */
  readonly inputRef: (field: TField) => RefCallback<Focusable>;
  /** The message about the whole form, for the alert above its button; `null` when there is none. */
  readonly formError: string | null;
  /** The command's message about `field`, shown when the field has no message of its own; `undefined` without one. */
  readonly fieldError: (field: TField) => string | undefined;
  /** Shows a command's message: beside its field, which gets focus, or for the whole form. */
  readonly show: (error: SubmitError) => void;
  /** Clears every message, as the form is sent again. */
  readonly clear: () => void;
  /** Clears the message beside `field`, once the person changes it. */
  readonly clearField: (field: TField) => void;
  /** Focuses the first field, in the form's order, that `isInvalid` names; after a send that failed validation. */
  readonly focusFirst: (isInvalid: (field: TField) => boolean) => void;
}

interface Shown<TField extends string> {
  readonly message: string;
  readonly field: TField | undefined;
}

/**
 * The feedback of one form. `fields` lists its fields in the order they appear, which is the order focus looks in. A
 * command's message about a field this form does not have is shown for the whole form, so nothing is lost. A field
 * without a focusable input (a checkbox) is skipped by focus, and its message still shows beside it.
 */
export function useFormFeedback<TField extends string>(fields: readonly TField[]): FormFeedback<TField> {
  const inputs = useRef(new Map<TField, Focusable>());
  const refs = useRef(new Map<TField, RefCallback<Focusable>>());
  const [shown, setShown] = useState<Shown<TField> | null>(null);

  const inputRef = useCallback((field: TField): RefCallback<Focusable> => {
    const known = refs.current.get(field);
    if (known !== undefined) return known;
    const ref: RefCallback<Focusable> = (input: Focusable | null): void => {
      if (input === null) inputs.current.delete(field);
      else inputs.current.set(field, input);
    };
    refs.current.set(field, ref);
    return ref;
  }, []);

  const show = useCallback(
    ({ message, field: named }: SubmitError): void => {
      const field = fields.find((candidate: TField): boolean => candidate === named);
      setShown({ message, field });
      if (field !== undefined) inputs.current.get(field)?.focus();
    },
    [fields],
  );

  const clear = useCallback((): void => setShown(null), []);

  const clearField = useCallback((field: TField): void => {
    setShown((current: Shown<TField> | null): Shown<TField> | null => (current?.field === field ? null : current));
  }, []);

  const focusFirst = useCallback(
    (isInvalid: (field: TField) => boolean): void => {
      const field = fields.find((candidate: TField): boolean => isInvalid(candidate) && inputs.current.has(candidate));
      if (field !== undefined) inputs.current.get(field)?.focus();
    },
    [fields],
  );

  return useMemo(
    (): FormFeedback<TField> => ({
      inputRef,
      formError: shown !== null && shown.field === undefined ? shown.message : null,
      fieldError: (field: TField): string | undefined => (shown !== null && shown.field === field ? shown.message : undefined),
      show,
      clear,
      clearField,
      focusFirst,
    }),
    [inputRef, shown, show, clear, clearField, focusFirst],
  );
}

/** A TanStack Form field's errors: Zod issues, or anything else a validator returned. */
interface FieldErrors {
  readonly errors: readonly ({ readonly message: string } | undefined)[];
}

/**
 * The one message to show under a field: its own first validation message, or else the command's message about it.
 * The kit's fields show one line, so the first problem is named and the next appears once it is fixed.
 */
export function messageFor<TField extends string>(
  meta: FieldErrors,
  feedback: Pick<FormFeedback<TField>, "fieldError">,
  field: TField,
): string | undefined {
  return meta.errors.find((error): boolean => error !== undefined)?.message ?? feedback.fieldError(field);
}
