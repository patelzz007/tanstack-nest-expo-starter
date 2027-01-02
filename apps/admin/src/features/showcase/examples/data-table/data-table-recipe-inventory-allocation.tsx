import { StockAllocationRowSchema, type StockAllocationRow } from "@repo/contracts/showcase";
import { gridCellValue, type GridCellValue, type GridRecordModel } from "@repo/ui-kit-logic";
import {
  clipboard,
  editing,
  formatting,
  formulas,
  history,
  rangeSelection,
  Spreadsheet,
  validation,
  type SpreadsheetCellValidator,
  type SpreadsheetColumn,
  type SpreadsheetTransactionEvent,
  type SpreadsheetValidationInput,
  type SpreadsheetValidationResult,
} from "@repo/ui/components/spreadsheet";
import { cn } from "@repo/ui/lib/utils";
import * as React from "react";
import { z } from "zod";

import { useShowcaseDatasetSource } from "@/features/showcase/application/showcase-dataset-source";
import { useShowcaseSheetRows } from "@/features/showcase/application/showcase-sheet-rows";
import { useShowcaseSheetCommands } from "@/features/showcase/application/showcase-sheet-writes";

import { DataTableFrame } from "./data-table-frame";

/** The API's stock allocations: six SKUs in their warehouses. */
export const ALLOCATIONS_DATASET = "stock-allocations";
/** The most rows the recipe reads: every allocation the dataset holds. */
const MOST_ALLOCATIONS = 100;

/** One SKU in one warehouse: what is on the shelf, and how it is spoken for. */
export type Allocation = StockAllocationRow;

/** What is left to promise: on hand less allocated and reserved. */
export function availableOf(row: Allocation): number {
  return row.onHand - row.allocated - row.reserved;
}

type Commitment = "allocated" | "reserved";

/**
 * The refusal of a figure that promises more than the shelf holds, or `null` to accept it. It weighs the new figure
 * against the row's other commitment as the sheet holds it now.
 */
export function commitmentRefusal(row: Allocation, column: Commitment, units: number): string | null {
  const other = column === "allocated" ? row.reserved : row.allocated;
  const room = row.onHand - other;
  return units > room ? `At most ${String(room)} can be ${column} here` : null;
}

/** The commitment a column holds, or `null` for a column that is not one. */
function commitmentOf(columnId: string): Commitment | null {
  return columnId === "allocated" || columnId === "reserved" ? columnId : null;
}

/** A whole, non-negative number of units, or `null`. */
const unitsSchema = z.number().int().nonnegative();

/**
 * The validator the sheet asks before it takes an edit, a paste or a fill: a commitment must be a whole number of
 * units, and must not promise more than is on the shelf. `current` gives a row as the sheet holds it now.
 */
export function allocationValidator(current: (rowId: string) => Allocation | undefined): SpreadsheetCellValidator {
  return {
    validate: ({ rowId, columnId, value }: SpreadsheetValidationInput): SpreadsheetValidationResult => {
      const commitment = commitmentOf(columnId);
      const row = current(rowId);
      if (commitment === null || row === undefined) {
        return { ok: true };
      }
      const units = unitsSchema.safeParse(value);
      if (!units.success) {
        return { ok: false, message: "Enter a whole number of units" };
      }
      const refusal = commitmentRefusal(row, commitment, units.data);
      return refusal === null ? { ok: true } : { ok: false, message: refusal };
    },
  };
}

/** The rows as the sheet holds them now, kept outside React state for the validator, which runs between renders. */
export interface AllocationBook {
  readonly find: (rowId: string) => Allocation | undefined;
  readonly update: (rows: readonly Allocation[]) => void;
}

/** A book that starts with `initial`. */
export function createAllocationBook(initial: readonly Allocation[]): AllocationBook {
  let rows = initial;
  return {
    find: (rowId: string): Allocation | undefined => rows.find((row) => row.id === rowId),
    update: (next: readonly Allocation[]): void => {
      rows = next;
    },
  };
}

/** A cell's value as a whole number of units, or `fallback` when it holds something else. */
function unitsIn(value: GridCellValue, fallback: number): number {
  const units = unitsSchema.safeParse(value);
  return units.success ? units.data : fallback;
}

/** The rows with the commitments the sheet's model holds now. A pure step, so it is testable. */
export function allocationsFromModel(rows: readonly Allocation[], model: GridRecordModel): Allocation[] {
  return rows.map((row): Allocation => ({
    ...row,
    allocated: unitsIn(gridCellValue(model, row.id, "allocated"), row.allocated),
    reserved: unitsIn(gridCellValue(model, row.id, "reserved"), row.reserved),
  }));
}

/** A row's share of shelf space as a stacked bar: allocated, reserved, then what is free. */
const PERCENT = 100;

/** The bar of one row's stock: allocated, then reserved, then the free rest. */
function AllocationBar({ row }: { readonly row: Allocation }): React.JSX.Element {
  const share = (units: number): string => `${String(row.onHand === 0 ? 0 : (units / row.onHand) * PERCENT)}%`;
  return (
    <div className="flex h-2 w-full overflow-hidden rounded-full bg-muted" aria-hidden="true">
      <div className="bg-primary" style={{ width: share(row.allocated) }} />
      <div className="bg-warning" style={{ width: share(row.reserved) }} />
    </div>
  );
}

/** Fewer free units than this is shown as tight. */
const TIGHT_BELOW = 5;

/** Each row's stock as a bar with its figures, as the API holds them after every save. */
function AllocationSummary({ rows }: { readonly rows: readonly Allocation[] }): React.JSX.Element {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="How the stock is spoken for">
      {rows.map((row) => {
        const free = availableOf(row);
        return (
          <li key={row.id} className="grid gap-1.5 rounded-md border p-3 text-sm">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-mono text-xs">{row.sku}</span>
              <span className="text-xs text-muted-foreground">{row.warehouse}</span>
            </div>
            <AllocationBar row={row} />
            <p className="text-xs text-muted-foreground tabular-nums">
              {row.allocated} allocated · {row.reserved} reserved ·{" "}
              <span className={cn("font-medium", free < TIGHT_BELOW ? "text-warning-foreground" : "text-success-foreground")}>
                {free} free
              </span>
            </p>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * SKU and warehouse (read-only, the SKU pinned), On hand (read-only), Allocated and Reserved (edited), and Free: a
 * formula the sheet works out again after every change, `=C-D-E` of its own row.
 */
const COLUMNS: readonly SpreadsheetColumn<Allocation>[] = [
  { id: "sku", header: "SKU", accessor: (row) => row.sku, type: "text", readOnly: true, pin: "start", width: 130 },
  { id: "warehouse", header: "Warehouse", accessor: (row) => row.warehouse, type: "text", readOnly: true, width: 140 },
  { id: "onHand", header: "On hand", accessor: (row) => row.onHand, type: "number", readOnly: true, width: 100 },
  { id: "allocated", header: "Allocated", accessor: (row) => row.allocated, type: "number", width: 110 },
  { id: "reserved", header: "Reserved", accessor: (row) => row.reserved, type: "number", width: 110 },
  {
    id: "free",
    header: "Free",
    accessor: (_row, { rowNumber }): string => {
      const number = String(rowNumber);
      return `=C${number}-D${number}-E${number}`;
    },
    type: "number",
    formulas: true,
    readOnly: true,
    width: 90,
  },
];

/** A row's stable id. */
function getAllocationId(row: Allocation): string {
  return row.id;
}

/**
 * Recipe: inventory allocation, on the `Spreadsheet`. Allocated and Reserved are edited in place; each refuses a
 * figure that would promise more than is on the shelf, with the reason under the editor, and the API refuses it too.
 * Free is a formula of its row. Each edit is saved to the API as a change of its row, and the bars under the sheet
 * show how each row's stock is spoken for as the API holds it. Undo and Redo walk back through the edits.
 */
export function DataTableRecipeInventoryAllocation(): React.JSX.Element {
  // The API's allocations, read again after every save: the bars show them, and the validator starts from them.
  const allocations = useShowcaseSheetRows(ALLOCATIONS_DATASET, StockAllocationRowSchema, MOST_ALLOCATIONS);
  const source = useShowcaseDatasetSource(ALLOCATIONS_DATASET, StockAllocationRowSchema);
  const commandPort = useShowcaseSheetCommands(ALLOCATIONS_DATASET);
  // Built once: the sheet reads its features when it mounts. The book is what the validator weighs a new figure
  // against: the rows as the sheet holds them after its last change, or as the API sent them since.
  const [{ book, features }] = React.useState(() => {
    const created = createAllocationBook(allocations);
    return {
      book: created,
      features: [
        rangeSelection(),
        clipboard(),
        editing(),
        history(),
        formatting(),
        formulas(),
        validation({ validator: allocationValidator(created.find) }),
      ],
    };
  });

  React.useEffect((): void => {
    book.update(allocations);
  }, [allocations, book]);

  const handleTransaction = React.useCallback(
    (event: SpreadsheetTransactionEvent): void => {
      book.update(allocationsFromModel(allocations, event.document.model));
    },
    [allocations, book],
  );

  return (
    <DataTableFrame title="Stock allocation" description="Allocated and Reserved are editable; Free is worked out from them.">
      <Spreadsheet
        source={source}
        commandPort={commandPort}
        columns={COLUMNS}
        getRowId={getAllocationId}
        features={features}
        onTransaction={handleTransaction}
        locale="en-MY"
        height={280}
        aria-label="Stock allocation"
      />
      <AllocationSummary rows={allocations} />
    </DataTableFrame>
  );
}
