// Where a person's attention goes after they send an auth form: to the first field that is wrong, and to what the server
// said. TanStack Form owns what is typed and its validation; this owns the two things it does not: the inputs to focus,
// and the message a command answered with, beside its field or above the form. Every web auth form uses it, so they
// all behave alike. It knows no form and no copy.
import { type RefCallback, useCallback, useMemo, useRef, useState } from "react";

/** What a command answered when it failed: beside `field` if the form has that field, otherwise above the form. */
export interface SubmitError {
  readonly message: string;
  readonly field?: string;
}

/** One message, in the shape TanStack Form's field errors and `FieldError` take, so the two can be listed together. */
export interface FieldMessage {
  readonly message: string;
}

/** The messages a form shows after a command, and the focus that goes with them. */
export interface FormFeedback<TField extends string> {
  /** The ref for the input of `field`, so it can be focused. The same callback every time for one field. */
  readonly inputRef: (field: TField) => RefCallback<HTMLElement>;
  /** The message about the whole form, for the alert above it; `null` when there is none. */
  readonly formError: string | null;
  /** The command's message about `field`, to list after the field's own errors. Empty when there is none. */
  readonly fieldErrors: (field: TField) => readonly FieldMessage[];
  /** Shows a command's message: beside its field, which gets focus, or above the form. */
  readonly show: (error: SubmitError) => void;
  /** Clears every message, as the form is sent again. */
  readonly clear: () => void;
  /** Clears the message beside `field`, once the person changes it. */
  readonly clearField: (field: TField) => void;
  /** Focuses the first field, in the form's order, that `isInvalid` names; after a send that failed validation. */
  readonly focusFirst: (isInvalid: (field: TField) => boolean) => void;
}

const NO_MESSAGES: readonly FieldMessage[] = [];

interface Shown<TField extends string> {
  readonly message: string;
  readonly field: TField | undefined;
}

/**
 * The feedback of one form. `fields` lists its fields in the order they appear, which is the order focus looks in. A
 * command's message about a field this form does not have goes above the form, so nothing is lost.
 */
export function useFormFeedback<TField extends string>(fields: readonly TField[]): FormFeedback<TField> {
  const elements = useRef(new Map<TField, HTMLElement>());
  const refs = useRef(new Map<TField, RefCallback<HTMLElement>>());
  const [shown, setShown] = useState<Shown<TField> | null>(null);

  const inputRef = useCallback((field: TField): RefCallback<HTMLElement> => {
    const known = refs.current.get(field);
    if (known !== undefined) return known;
    const ref: RefCallback<HTMLElement> = (element: HTMLElement | null): void => {
      if (element === null) elements.current.delete(field);
      else elements.current.set(field, element);
    };
    refs.current.set(field, ref);
    return ref;
  }, []);

  const focus = useCallback((field: TField): void => {
    elements.current.get(field)?.focus();
  }, []);

  const show = useCallback(
    ({ message, field: named }: SubmitError): void => {
      const field = fields.find((candidate: TField): boolean => candidate === named);
      setShown({ message, field });
      if (field !== undefined) focus(field);
    },
    [fields, focus],
  );

  const clear = useCallback((): void => setShown(null), []);

  const clearField = useCallback((field: TField): void => {
    setShown((current: Shown<TField> | null): Shown<TField> | null => (current?.field === field ? null : current));
  }, []);

  const focusFirst = useCallback(
    (isInvalid: (field: TField) => boolean): void => {
      const field = fields.find(isInvalid);
      if (field !== undefined) focus(field);
    },
    [fields, focus],
  );

  return useMemo(
    (): FormFeedback<TField> => ({
      inputRef,
      formError: shown !== null && shown.field === undefined ? shown.message : null,
      fieldErrors: (field: TField): readonly FieldMessage[] =>
        shown !== null && shown.field === field ? [{ message: shown.message }] : NO_MESSAGES,
      show,
      clear,
      clearField,
      focusFirst,
    }),
    [inputRef, shown, show, clear, clearField, focusFirst],
  );
}
