// Why an edit was refused before it was sent (spec §5.7 "validation"), as data. The domain never holds words: a problem
// is a code with the numbers it needs, and the grid's `dataGrid` label packs (en, ms, zh-Hans, ta) say it in the
// language on screen. Only a consumer's own check speaks for itself, with `custom`.
//
// A column checks its value with a zod schema, a function, or both (schema first). A schema's built-in checks become
// the codes below, so "at least 3 characters" is said in Malay under a Malay pack; a refinement (`.refine(…, "…")`),
// or a built-in check given its own words (`.min(1, { error: "Enter a title" })`), carries the consumer's own message,
// which is theirs to translate.

import { z } from "zod";

import type { GridEditValue } from "./edit-value";

/** Why a draft cannot be written. */
export type GridEditProblem =
  /** The cell may not be empty. */
  | { readonly code: "required" }
  /** The text is not a number. */
  | { readonly code: "not-a-number" }
  /** The number has more decimal places than the column keeps (a currency's minor units). */
  | { readonly code: "too-precise"; readonly places: number }
  /** The number is below `minimum` (or at it, when `inclusive` is false). */
  | { readonly code: "too-small"; readonly minimum: number; readonly inclusive: boolean }
  /** The number is above `maximum` (or at it, when `inclusive` is false). */
  | { readonly code: "too-big"; readonly maximum: number; readonly inclusive: boolean }
  /** The text is shorter than `minimum` characters. */
  | { readonly code: "too-short"; readonly minimum: number }
  /** The text is longer than `maximum` characters. */
  | { readonly code: "too-long"; readonly maximum: number }
  /** Fewer than `minimum` choices are picked. */
  | { readonly code: "too-few"; readonly minimum: number }
  /** More than `maximum` choices are picked. */
  | { readonly code: "too-many"; readonly maximum: number }
  /** The value must be a whole number. */
  | { readonly code: "not-whole" }
  /** The value is not one of the column's options. */
  | { readonly code: "invalid-option" }
  /** The text is not in the form the column needs (an email, a code). */
  | { readonly code: "invalid-format" }
  /** The value is not right, for no reason the codes name. */
  | { readonly code: "invalid" }
  /** The consumer's own check refused it, in its own words. */
  | { readonly code: "custom"; readonly message: string };

/** A consumer's own check: its message when the value is refused, `null` when it is fine. */
export type GridEditValidator = (value: GridEditValue) => string | null;

/** How a column checks what is typed: a zod schema, a function, or both (the schema first). */
export interface GridEditRule {
  readonly schema?: z.ZodType<GridEditValue> | undefined;
  readonly validate?: GridEditValidator | undefined;
}

/** The longest consumer message kept; a longer one is cut, so a check cannot flood the live region. */
export const GRID_MAX_EDIT_MESSAGE_LENGTH = 500;

/** A zod `too_small` issue as a problem, by what was measured. */
function tooSmallOf(issue: z.core.$ZodIssueTooSmall): GridEditProblem {
  const minimum = Number(issue.minimum);
  if (issue.origin === "string") return minimum <= 1 ? { code: "required" } : { code: "too-short", minimum };
  if (issue.origin === "array" || issue.origin === "set") return { code: "too-few", minimum };
  return { code: "too-small", minimum, inclusive: issue.inclusive ?? true };
}

/** A zod `too_big` issue as a problem, by what was measured. */
function tooBigOf(issue: z.core.$ZodIssueTooBig): GridEditProblem {
  const maximum = Number(issue.maximum);
  if (issue.origin === "string") return { code: "too-long", maximum };
  if (issue.origin === "array" || issue.origin === "set") return { code: "too-many", maximum };
  return { code: "too-big", maximum, inclusive: issue.inclusive ?? true };
}

/** A consumer's message, trimmed and bounded; an empty one is a plain refusal. */
function customOf(message: string): GridEditProblem {
  const text = message.trim().slice(0, GRID_MAX_EDIT_MESSAGE_LENGTH);
  return text === "" ? { code: "invalid" } : { code: "custom", message: text };
}

/** One zod issue about `value` as a problem. */
export function gridEditProblemOfIssue(issue: z.core.$ZodIssue, value: GridEditValue): GridEditProblem {
  switch (issue.code) {
    case "too_small":
      return tooSmallOf(issue);
    case "too_big":
      return tooBigOf(issue);
    case "invalid_type":
      if (value === null) return { code: "required" };
      return issue.expected === "int" ? { code: "not-whole" } : { code: "invalid" };
    case "invalid_format":
      return { code: "invalid-format" };
    case "invalid_value":
      return { code: "invalid-option" };
    case "custom":
      return customOf(issue.message);
    default:
      return { code: "invalid" };
  }
}

/**
 * The words a parse gives a check that has none of its own. A schema's own words come before a parse's (zod's order),
 * so an issue with any other message says what the schema told it to; a blank is a plain refusal.
 */
const NO_OWN_WORDS = " ";

/** The first issue `schema` finds with `value`, with a blank for a check that has no words of its own. */
function firstIssue(schema: z.ZodType<GridEditValue> | undefined, value: GridEditValue): z.core.$ZodIssue | undefined {
  const parsed = schema?.safeParse(value, { error: (): string => NO_OWN_WORDS });
  return parsed === undefined || parsed.success ? undefined : parsed.error.issues.at(0);
}

/** Whether an issue says what its schema told it to: a refinement's words, or a built-in check's own. */
function hasOwnWords(issue: z.core.$ZodIssue): boolean {
  return issue.code !== "custom" && issue.message !== NO_OWN_WORDS;
}

/**
 * The first problem `rule` finds with `value`, or `null` when the value may be written. An emptied cell is also read
 * as empty text, so a text schema's own words for empty text (`min(1, { error: "Enter a title" })`) say why.
 */
export function validateGridEditValue(value: GridEditValue, rule: GridEditRule): GridEditProblem | null {
  const issue = firstIssue(rule.schema, value);
  if (issue !== undefined) {
    const blank = value === null ? firstIssue(rule.schema, "") : undefined;
    if (blank !== undefined && hasOwnWords(blank)) return customOf(blank.message);
    return hasOwnWords(issue) ? customOf(issue.message) : gridEditProblemOfIssue(issue, value);
  }
  const message = rule.validate?.(value) ?? null;
  return message === null ? null : customOf(message);
}
