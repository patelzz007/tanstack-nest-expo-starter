/**
 * What every formatter returns: text with an optional semantic tone, or a reason the value could not be written. A
 * failure is a value, never a thrown error, so one bad cell renders a placeholder and the rest of the table carries on.
 */
import { z } from "zod";

/**
 * A semantic tone from the design system, never a raw colour. The web kit maps each tone to its tokens
 * (`StatusTone` in `@repo/ui`), so a restyle never touches a rule or a formatter.
 */
export const CellToneSchema = z.enum(["success", "warning", "danger", "info", "neutral", "muted"]);

/** One semantic tone: `success`, `warning`, `danger`, `info`, `neutral` or `muted`. */
export type CellTone = z.output<typeof CellToneSchema>;

/** One cell value as a formatter receives it: the scalars a row field holds. */
export type CellScalar = string | number | bigint | boolean | null | undefined;

/** Why a value could not be formatted. */
export type FormatFailure =
  | "not-a-number"
  | "not-finite"
  | "not-an-integer"
  | "unknown-currency"
  | "invalid-date"
  | "invalid-pattern"
  | "wrong-type";

/** A value written as text. `negative` is true when the text shows a negative amount, so a renderer can say so too. */
export interface FormattedValue {
  readonly kind: "formatted";
  readonly text: string;
  /** The tone the format itself gives the value (a negative amount in the `tone` style is `danger`), or `null`. */
  readonly tone: CellTone | null;
  readonly negative: boolean;
}

/** A missing value (`null` or `undefined`): the renderer shows its own "no value" placeholder. */
export interface EmptyValue {
  readonly kind: "empty";
}

/** A value of the wrong shape for its format: the renderer shows a placeholder and names the problem. */
export interface InvalidValue {
  readonly kind: "invalid";
  readonly reason: FormatFailure;
}

/** The outcome of formatting one value. */
export type FormatResult = FormattedValue | EmptyValue | InvalidValue;

/** The empty result, shared. */
export const EMPTY_FORMAT_RESULT: EmptyValue = { kind: "empty" };

/** A formatted result with no tone of its own. */
export function formatted(text: string, negative = false, tone: CellTone | null = null): FormattedValue {
  return { kind: "formatted", text, tone, negative };
}

/** An invalid result for `reason`. */
export function invalid(reason: FormatFailure): InvalidValue {
  return { kind: "invalid", reason };
}

/** The text of a result, or `fallback` when it is empty or invalid: for exports and accessible names. */
export function formatResultText(result: FormatResult, fallback: string): string {
  return result.kind === "formatted" ? result.text : fallback;
}
