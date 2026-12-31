// The toolbar's format menu as data: each choice is a format from the shared formatting module (spec §5.7
// "Formatting"), so a cell formatted here reads exactly as a column given the same format.

import { ColumnFormatSchema, type ColumnFormat, type NegativeStyle } from "@repo/ui-kit-logic";

/** A choice of the format menu. */
export type SpreadsheetFormatKind = "general" | "number" | "currency" | "percent" | "date";

/** The menu's choices, in order. */
export const SPREADSHEET_FORMAT_KINDS: readonly SpreadsheetFormatKind[] = ["general", "number", "currency", "percent", "date"];

/** The ways a negative amount is written, in the menu's order. */
export const SPREADSHEET_NEGATIVE_STYLES: readonly NegativeStyle[] = ["minus", "parentheses", "tone"];

/** The format of a menu choice: `null` for General. A currency code that is not ISO 4217 falls back to USD. */
export function spreadsheetFormat(kind: SpreadsheetFormatKind, currency: string): ColumnFormat | null {
  switch (kind) {
    case "general":
      return null;
    case "number":
      return ColumnFormatSchema.parse({ type: "number", minimumFractionDigits: 2, maximumFractionDigits: 2 });
    case "currency": {
      const money = ColumnFormatSchema.safeParse({ type: "currency", currency });
      return money.success ? money.data : ColumnFormatSchema.parse({ type: "currency", currency: "USD" });
    }
    case "percent":
      return ColumnFormatSchema.parse({ type: "percentage", input: "ratio" });
    case "date":
      return ColumnFormatSchema.parse({ type: "localDate" });
  }
}

/** A format with another negative style: numbers and money take it; anything else becomes a number that does. */
export function withNegativeStyle(format: ColumnFormat | null, negative: NegativeStyle): ColumnFormat {
  if (format?.type === "number" || format?.type === "currency") {
    return { ...format, negative };
  }
  return ColumnFormatSchema.parse({ type: "number", minimumFractionDigits: 2, maximumFractionDigits: 2, negative });
}
