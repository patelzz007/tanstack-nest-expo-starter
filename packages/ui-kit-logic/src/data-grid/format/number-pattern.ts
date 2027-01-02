/**
 * Custom number formats: a small, safe subset of the spreadsheet number-format language. A pattern is parsed into a
 * value object once and never evaluated as code. Up to three sections, `positive;negative;zero`:
 *
 * | Token       | Meaning                                                                                  |
 * | ----------- | ---------------------------------------------------------------------------------------- |
 * | `0`         | a digit, padded with zero (`000` writes `7` as `007`; `0.00` keeps two decimals)           |
 * | `#`         | an optional digit (`#,##0.##` writes up to two decimals)                                  |
 * | `,`         | the locale's grouping separator, when it sits between integer digits                      |
 * | `.`         | the locale's decimal separator (once per section)                                         |
 * | `%`         | multiplies by 100 and writes a percent sign                                               |
 * | `"text"`    | literal text                                                                              |
 * | `\c`        | the literal character `c`                                                                 |
 * | `[tone]`    | the section's semantic tone: `[success]`, `[warning]`, `[danger]`, `[info]`, `[muted]`, `[neutral]` |
 * | space `$ - + ( ) : / ¤`| literal characters                                                             |
 *
 * The digits form one block; literal text goes before or after it. Anything else is an invalid pattern, reported as
 * a value. A pattern is at most {@link MAX_NUMBER_PATTERN_LENGTH} characters.
 */
import { z } from "zod";

import {
  CellToneSchema,
  EMPTY_FORMAT_RESULT,
  formatted,
  invalid,
  type CellScalar,
  type CellTone,
  type FormatResult,
} from "./format-result";
import { cachedNumberFormat, normalizeIntlSpace } from "./intl-cache";

/** The longest pattern accepted: a bound on the parser's work. */
export const MAX_NUMBER_PATTERN_LENGTH = 100;

/** The most sections: positive, negative and zero. */
const MAX_SECTIONS = 3;

/** The most digits either side of the decimal point (`Intl`'s limits are 21 and 20). */
const MAX_PATTERN_DIGITS = 20;

/** Characters written as they are, without quotes. */
const BARE_LITERALS = new Set([" ", "$", "-", "+", "(", ")", ":", "/", "¤"]);

/** Percent units per whole. */
const PERCENT_SCALE = 100;

/** One parsed section: the text around the digits, the digit layout and the tone. */
export interface NumberPatternSection {
  readonly prefix: string;
  readonly suffix: string;
  /** Zero-padded integer digits (`000` is 3). */
  readonly minimumIntegerDigits: number;
  readonly useGrouping: boolean;
  readonly minimumFractionDigits: number;
  readonly maximumFractionDigits: number;
  readonly percent: boolean;
  readonly tone: CellTone | null;
}

/** A parsed pattern: one section for every value, or separate sections for negatives and zero. */
export interface NumberPattern {
  readonly positive: NumberPatternSection;
  readonly negative: NumberPatternSection | null;
  readonly zero: NumberPatternSection | null;
}

/** Why a pattern was refused. */
export type NumberPatternError =
  | "too-long"
  | "too-many-sections"
  | "no-digits"
  | "digits-split"
  | "unclosed-quote"
  | "dangling-escape"
  | "unknown-tone"
  | "unexpected-character"
  | "too-many-digits";

/** The outcome of parsing a pattern. */
export type NumberPatternParse =
  | { readonly ok: true; readonly pattern: NumberPattern }
  | { readonly ok: false; readonly error: NumberPatternError };

/** The state of one section while its characters are read. */
interface SectionDraft {
  prefix: string;
  suffix: string;
  /** `before` the digit block, `in` it, or `after` it. */
  phase: "before" | "in" | "after";
  integerZeros: number;
  integerDigits: number;
  grouping: boolean;
  fractionZeros: number;
  fractionDigits: number;
  fractionHasHash: boolean;
  inFraction: boolean;
  percent: boolean;
  tone: CellTone | null;
}

/** A fresh draft. */
function emptyDraft(): SectionDraft {
  return {
    prefix: "",
    suffix: "",
    phase: "before",
    integerZeros: 0,
    integerDigits: 0,
    grouping: false,
    fractionZeros: 0,
    fractionDigits: 0,
    fractionHasHash: false,
    inFraction: false,
    percent: false,
    tone: null,
  };
}

/** Adds literal text to whichever side of the digit block the draft is on. */
function addLiteral(draft: SectionDraft, text: string): void {
  if (draft.phase === "before") {
    draft.prefix += text;
  } else {
    draft.phase = "after";
    draft.suffix += text;
  }
}

/** Reads one digit-block character (`0`, `#`, `,`, `.`) into the draft. */
function addDigitToken(draft: SectionDraft, char: string): NumberPatternError | null {
  if (draft.phase === "after") {
    return "digits-split";
  }
  draft.phase = "in";
  if (char === ".") {
    if (draft.inFraction) {
      return "digits-split";
    }
    draft.inFraction = true;
    return null;
  }
  if (char === ",") {
    draft.grouping = draft.grouping || !draft.inFraction;
    return null;
  }
  if (draft.inFraction) {
    draft.fractionHasHash = draft.fractionHasHash || char === "#";
    draft.fractionZeros += draft.fractionHasHash ? 0 : 1;
    draft.fractionDigits += 1;
  } else {
    draft.integerDigits += 1;
    draft.integerZeros += char === "0" ? 1 : 0;
  }
  return null;
}

/** The finished section of a draft, or the reason it is not one. */
function finishDraft(draft: SectionDraft): NumberPatternSection | NumberPatternError {
  if (draft.integerDigits === 0 && draft.fractionDigits === 0) {
    return "no-digits";
  }
  if (draft.integerDigits > MAX_PATTERN_DIGITS || draft.fractionDigits > MAX_PATTERN_DIGITS) {
    return "too-many-digits";
  }
  return {
    prefix: draft.prefix,
    suffix: draft.suffix,
    minimumIntegerDigits: Math.max(1, draft.integerZeros),
    useGrouping: draft.grouping,
    minimumFractionDigits: draft.fractionZeros,
    maximumFractionDigits: draft.fractionDigits,
    percent: draft.percent,
    tone: draft.tone,
  };
}

/** Whether a finish produced a section rather than an error. */
function isSection(value: NumberPatternSection | NumberPatternError): value is NumberPatternSection {
  return !z.string().safeParse(value).success;
}

/** Reads `[tone]` starting at `start` (the `[`); returns the index after `]`, or an error. */
function readTone(source: string, start: number, draft: SectionDraft): number | NumberPatternError {
  const end = source.indexOf("]", start);
  const tone = CellToneSchema.safeParse(end === -1 ? "" : source.slice(start + 1, end));
  if (!tone.success) {
    return "unknown-tone";
  }
  draft.tone = tone.data;
  return end + 1;
}

/** Reads `"text"` starting at `start` (the opening quote); returns the index after the closing quote, or an error. */
function readQuoted(source: string, start: number, draft: SectionDraft): number | NumberPatternError {
  const end = source.indexOf('"', start + 1);
  if (end === -1) {
    return "unclosed-quote";
  }
  addLiteral(draft, source.slice(start + 1, end));
  return end + 1;
}

/** Whether a reader returned a position rather than an error. */
function isPosition(value: number | NumberPatternError): value is number {
  return z.number().safeParse(value).success;
}

/** Parses one section's source. */
function parseSection(source: string): NumberPatternSection | NumberPatternError {
  const draft = emptyDraft();
  let index = 0;
  while (index < source.length) {
    const char = source.charAt(index);
    let next: number | NumberPatternError = index + 1;
    if (char === "0" || char === "#" || char === "," || char === ".") {
      const error = addDigitToken(draft, char);
      next = error ?? next;
    } else if (char === "%") {
      draft.percent = true;
      addLiteral(draft, "%");
    } else if (char === '"') {
      next = readQuoted(source, index, draft);
    } else if (char === "[") {
      next = readTone(source, index, draft);
    } else if (char === "\\") {
      next = index + 1 < source.length ? index + 2 : "dangling-escape";
      addLiteral(draft, source.charAt(index + 1));
    } else if (BARE_LITERALS.has(char)) {
      addLiteral(draft, char);
    } else {
      next = "unexpected-character";
    }
    if (!isPosition(next)) {
      return next;
    }
    index = next;
  }
  return finishDraft(draft);
}

/** A pattern's sections: the first, which every pattern has, and the rest. */
interface PatternSources {
  readonly first: string;
  readonly rest: readonly string[];
}

/** Splits a pattern on `;`, ignoring a semicolon inside quotes or after a backslash. */
function splitSections(pattern: string): PatternSources {
  let first: string | null = null;
  const rest: string[] = [];
  let current = "";
  let quoted = false;
  let escaped = false;
  for (const char of pattern) {
    if (char === ";" && !quoted && !escaped) {
      if (first === null) {
        first = current;
      } else {
        rest.push(current);
      }
      current = "";
      continue;
    }
    quoted = char === '"' && !escaped ? !quoted : quoted;
    escaped = !escaped && char === "\\";
    current += char;
  }
  return first === null ? { first: current, rest } : { first, rest: [...rest, current] };
}

/** Parses a number pattern such as `#,##0.00;[danger](#,##0.00);"–"`. Never throws, never evaluates. */
export function parseNumberPattern(pattern: string): NumberPatternParse {
  if (pattern.length > MAX_NUMBER_PATTERN_LENGTH) {
    return { ok: false, error: "too-long" };
  }
  const { first, rest } = splitSections(pattern);
  if (rest.length >= MAX_SECTIONS) {
    return { ok: false, error: "too-many-sections" };
  }
  const positive = parseSection(first);
  if (!isSection(positive)) {
    return { ok: false, error: positive };
  }
  const others: NumberPatternSection[] = [];
  for (const source of rest) {
    const section = parseSection(source);
    if (!isSection(section)) {
      return { ok: false, error: section };
    }
    others.push(section);
  }
  const [negative = null, zero = null] = others;
  return { ok: true, pattern: { positive, negative, zero } };
}

/** Writes the magnitude of `value` with one section's layout. */
function writeSection(magnitude: number, section: NumberPatternSection, locale: string): string {
  const scaled = section.percent ? magnitude * PERCENT_SCALE : magnitude;
  const digits = cachedNumberFormat(locale, {
    minimumIntegerDigits: section.minimumIntegerDigits,
    minimumFractionDigits: section.minimumFractionDigits,
    maximumFractionDigits: section.maximumFractionDigits,
    useGrouping: section.useGrouping,
  }).format(scaled);
  return normalizeIntlSpace(`${section.prefix}${digits}${section.suffix}`);
}

/**
 * `value` written with a parsed pattern in `locale`. A negative value uses the negative section without a sign of its
 * own (its text says how it reads), or the first section with a minus sign; zero uses the zero section when there is one.
 */
export function formatWithNumberPattern(value: CellScalar, pattern: NumberPattern, locale: string): FormatResult {
  if (value === null || value === undefined) {
    return EMPTY_FORMAT_RESULT;
  }
  if (Number.isNaN(value)) {
    return invalid("not-a-number");
  }
  if (value === Number.POSITIVE_INFINITY || value === Number.NEGATIVE_INFINITY) {
    return invalid("not-finite");
  }
  const number = z.number().safeParse(value);
  if (!number.success) {
    return invalid("wrong-type");
  }
  const amount = number.data;
  if (amount === 0 && pattern.zero !== null) {
    return formatted(writeSection(0, pattern.zero, locale), false, pattern.zero.tone);
  }
  if (amount < 0) {
    const section = pattern.negative ?? pattern.positive;
    const text = writeSection(-amount, section, locale);
    return formatted(pattern.negative === null ? `-${text}` : text, true, section.tone);
  }
  return formatted(writeSection(amount, pattern.positive, locale), false, pattern.positive.tone);
}
