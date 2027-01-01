import { BudgetLineRowSchema, type BudgetLineRow } from "@repo/contracts/showcase";
import type {
  GridCommandPort,
  GridDocument,
  GridQueryPort,
  GridTransactionCommand,
  SpreadsheetCellValidator,
  SpreadsheetColumn,
  SpreadsheetValidationInput,
  SpreadsheetValidationResult,
} from "@repo/ui/components/spreadsheet";

import { useShowcaseDatasetSource } from "@/features/showcase/application/showcase-dataset-source";

// The sample the Spreadsheet examples share: the lines of a small budget, which the API serves (`budget-lines`) and
// sorts, filters and searches; the sheet parses each with the schema from @repo/contracts/showcase. Every example
// edits the same cells and differs only in the feature it shows.

export type BudgetLine = BudgetLineRow;

/** The budget's dataset in the API. */
export const BUDGET_DATASET = "budget-lines";

/** The budget's lines, read from the API: the sheet's sort, filter and search go to it. */
export function useBudgetLines(): GridQueryPort<BudgetLine> {
  return useShowcaseDatasetSource(BUDGET_DATASET, BudgetLineRowSchema);
}

/** A row's stable id: every change names its cell by row id and column id. */
export function getBudgetLineId(line: BudgetLine): string {
  return line.id;
}

/** Typed or pasted text as a whole quantity, or `undefined` to refuse it. */
export function parseQuantity(raw: string): number | undefined {
  const quantity = Number(raw);
  return raw.trim() !== "" && Number.isInteger(quantity) && quantity >= 0 ? quantity : undefined;
}

/** Typed or pasted text as a price, or `undefined` to refuse it. A leading `RM` and thousands commas are accepted. */
export function parsePrice(raw: string): number | undefined {
  const cleaned = raw
    .trim()
    .replace(/^RM\s*/iu, "")
    .replaceAll(",", "");
  const price = Number(cleaned);
  return cleaned !== "" && Number.isFinite(price) && price >= 0 ? price : undefined;
}

/** Money in Malaysian ringgit, written in the viewer's locale (`RM 5,450.00` in `en-MY`). */
export const RINGGIT: SpreadsheetColumn<BudgetLine>["format"] = { type: "currency", currency: "MYR" };

/** The locale every example writes numbers and money in (answer 27). */
export const SHEET_LOCALE = "en-MY";

/**
 * The budget's columns: A Item, B Category, C Quantity, D Unit price, E Total. Total is a formula column the reader
 * cannot edit: each line's total is `=C{row}*D{row}` of the row the line sits on now, so it follows every edit, stays
 * right after the server sorts or filters the lines, and refuses a paste. The server cannot sort by it.
 */
export const BUDGET_COLUMNS: readonly SpreadsheetColumn<BudgetLine>[] = [
  { id: "item", header: "Item", accessor: (line) => line.item, type: "text", width: 200 },
  { id: "category", header: "Category", accessor: (line) => line.category, type: "text", width: 140 },
  { id: "quantity", header: "Quantity", accessor: (line) => line.quantity, type: "number", width: 100 },
  { id: "unitPrice", header: "Unit price", accessor: (line) => line.unitPrice, type: "number", format: RINGGIT, width: 130 },
  {
    id: "total",
    header: "Total",
    accessor: (_line, { rowNumber }) => `=C${String(rowNumber)}*D${String(rowNumber)}`,
    type: "number",
    formulas: true,
    readOnly: true,
    format: RINGGIT,
    width: 140,
  },
];

/** Why a quantity or a price is refused, or `null` for a value the line can hold. */
function budgetRefusal({ columnId, text }: SpreadsheetValidationInput): string | null {
  if (columnId === "quantity" && parseQuantity(text) === undefined) {
    return "Quantity is a whole number, 0 or more.";
  }
  if (columnId === "unitPrice" && parsePrice(text) === undefined) {
    return "Unit price can't be below zero.";
  }
  return null;
}

/**
 * The rules a column's type cannot know: a quantity is whole and not negative, and a price is not negative. An empty
 * cell (Delete) is allowed; it reads as 0 in the total.
 */
export const BUDGET_VALIDATOR: SpreadsheetCellValidator = {
  validate: (input: SpreadsheetValidationInput): SpreadsheetValidationResult => {
    const refusal = input.text.trim() === "" ? null : budgetRefusal(input);
    return refusal === null ? { ok: true } : { ok: false, message: refusal };
  },
};

/**
 * The lines as the sheet holds them after a change: each line's cells read back from the sheet's document, checked
 * against the schema. A line the document no longer holds, or whose cells the schema refuses, stays as it was.
 */
export function applyBudgetChanges(lines: readonly BudgetLine[], document: GridDocument): readonly BudgetLine[] {
  return lines.map((line): BudgetLine => {
    const record = document.model.records.get(line.id);
    if (record === undefined) {
      return line;
    }
    const written = BudgetLineRowSchema.safeParse({
      id: line.id,
      item: record.get("item") ?? "",
      category: record.get("category") ?? "",
      quantity: record.get("quantity") ?? 0,
      unitPrice: record.get("unitPrice") ?? 0,
    });
    return written.success ? written.data : line;
  });
}

/** Saves that wait for the reader's Save: the sheet's write port, and the button's side of it. */
export interface HeldSaves {
  /** The sheet's `commandPort`: each change waits here, marked "Saving" on its cells, until `saveAll`. */
  readonly port: GridCommandPort<GridTransactionCommand>;
  /** Lets every waiting change land, as a save that succeeded would, and clears their marks. */
  readonly saveAll: () => void;
}

/** A write port that holds every change until `saveAll`, telling `onCount` how many are waiting. */
export function holdSaves(onCount: (count: number) => void): HeldSaves {
  const waiting: (() => void)[] = [];
  return {
    port: {
      execute: (command: GridTransactionCommand) =>
        new Promise((resolve): void => {
          waiting.push((): void => {
            resolve({ kind: "applied", commandId: command.commandId });
          });
          onCount(waiting.length);
        }),
    },
    saveAll: (): void => {
      for (const land of waiting.splice(0)) land();
      onCount(0);
    },
  };
}

/** A write port that lands each change `delayMs` later, the way a request to a server would. */
export function savesAfter(delayMs: number): GridCommandPort<GridTransactionCommand> {
  return {
    execute: (command: GridTransactionCommand) =>
      new Promise((resolve): void => {
        setTimeout((): void => {
          resolve({ kind: "applied", commandId: command.commandId });
        }, delayMs);
      }),
  };
}
