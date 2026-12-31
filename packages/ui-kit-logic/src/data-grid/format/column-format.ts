/**
 * A column's format as one serialisable value object, and the one function that writes a cell with it. A saved view, a
 * preset or a consumer names a format here; parsing it with {@link ColumnFormatSchema} checks every option and compiles
 * custom patterns, so an invalid format is refused at the edge and never reaches a cell.
 */
import { z } from "zod";

import type { DisplayRegion } from "../../time/display-region";
import { CurrencyCodeSchema } from "./currency";
import { DateStyleSchema, formatInstantValue, formatLocalDateValue, formatRelativeInstantValue } from "./date-format";
import { formatWithDatePattern, parseDatePattern, type DatePattern } from "./date-pattern";
import { EMPTY_FORMAT_RESULT, formatted, invalid, type CellScalar, type FormatResult } from "./format-result";
import {
  CurrencyFormatSpecSchema,
  formatCurrencyValue,
  formatNumberValue,
  formatPercentageValue,
  NumberFormatSpecSchema,
  PercentageFormatSpecSchema,
} from "./number-format";
import { formatWithNumberPattern, parseNumberPattern, type NumberPattern } from "./number-pattern";

/** A number pattern, compiled when the format is parsed; an invalid one fails the parse with its reason. */
const CompiledNumberPatternSchema = z.string().transform((source, context): NumberPattern => {
  const parsed = parseNumberPattern(source);
  if (parsed.ok) {
    return parsed.pattern;
  }
  context.addIssue({ code: "custom", message: `Invalid number pattern: ${parsed.error}` });
  return z.NEVER;
});

/** A date pattern, compiled when the format is parsed. */
const CompiledDatePatternSchema = z.string().transform((source, context): DatePattern => {
  const parsed = parseDatePattern(source);
  if (parsed.ok) {
    return parsed.pattern;
  }
  context.addIssue({ code: "custom", message: `Invalid date pattern: ${parsed.error}` });
  return z.NEVER;
});

/** Every column format, by `type`. */
export const ColumnFormatSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("text") }),
  NumberFormatSpecSchema.extend({ type: z.literal("number") }),
  CurrencyFormatSpecSchema.extend({ type: z.literal("currency"), currency: CurrencyCodeSchema }),
  PercentageFormatSpecSchema.extend({ type: z.literal("percentage") }),
  /** An instant (epoch ms) in the viewer's zone. */
  z.object({ type: z.literal("date"), style: DateStyleSchema.default("date") }),
  z.object({ type: z.literal("time"), seconds: z.boolean().default(false) }),
  z.object({ type: z.literal("dateTime") }),
  /** A calendar date (`YYYY-MM-DD`) that never shifts across zones. */
  z.object({ type: z.literal("localDate"), style: DateStyleSchema.default("date") }),
  /** "5 minutes ago"; the absolute date and time until a clock is known. */
  z.object({ type: z.literal("relativeTime") }),
  /** The consumer's words for true and false (the kit has no copy of its own). */
  z.object({ type: z.literal("boolean"), trueLabel: z.string().min(1), falseLabel: z.string().min(1) }),
  z.object({ type: z.literal("numberPattern"), pattern: CompiledNumberPatternSchema }),
  z.object({ type: z.literal("datePattern"), pattern: CompiledDatePatternSchema }),
]);

/** A parsed column format. */
export type ColumnFormat = z.output<typeof ColumnFormatSchema>;

/** What a column format may be written as, before parsing (defaults filled, patterns as text). */
export type ColumnFormatInput = z.input<typeof ColumnFormatSchema>;

/** One column format type. */
export type ColumnFormatType = ColumnFormat["type"];

/** Where and when a cell is written: the viewer's locale and zone, and the current time once a clock is known. */
export interface FormatContext extends DisplayRegion {
  /** The current instant, or `null` during a server render and hydration (relative times then read absolute). */
  readonly nowMs: number | null;
}

/** A text cell: strings as they are, anything else the wrong type. */
function formatText(value: CellScalar): FormatResult {
  if (value === null || value === undefined) {
    return EMPTY_FORMAT_RESULT;
  }
  const text = z.string().safeParse(value);
  return text.success ? formatted(text.data) : invalid("wrong-type");
}

/** A boolean cell in the consumer's words. */
function formatBoolean(value: CellScalar, trueLabel: string, falseLabel: string): FormatResult {
  if (value === null || value === undefined) {
    return EMPTY_FORMAT_RESULT;
  }
  const flag = z.boolean().safeParse(value);
  if (!flag.success) {
    return invalid("wrong-type");
  }
  return formatted(flag.data ? trueLabel : falseLabel);
}

/**
 * `value` written with `format` for `context`: the one entry point a cell, an export of formatted values and an
 * accessible name all use, so they always agree.
 */
export function formatCellValue(value: CellScalar, format: ColumnFormat, context: FormatContext): FormatResult {
  switch (format.type) {
    case "text":
      return formatText(value);
    case "number":
      return formatNumberValue(value, format, context.locale);
    case "currency":
      return formatCurrencyValue(value, format.currency, format, context.locale);
    case "percentage":
      return formatPercentageValue(value, format, context.locale);
    case "date":
      return formatInstantValue(value, format.style, context);
    case "time":
      return formatInstantValue(value, format.seconds ? "timeWithSeconds" : "time", context);
    case "dateTime":
      return formatInstantValue(value, "dateTime", context);
    case "localDate":
      return formatLocalDateValue(value, format.style, context.locale);
    case "relativeTime":
      return context.nowMs === null
        ? formatInstantValue(value, "dateTime", context)
        : formatRelativeInstantValue(value, context.nowMs, context.locale);
    case "boolean":
      return formatBoolean(value, format.trueLabel, format.falseLabel);
    case "numberPattern":
      return formatWithNumberPattern(value, format.pattern, context.locale);
    case "datePattern":
      return formatWithDatePattern(value, format.pattern, context);
  }
}
