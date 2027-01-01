// Advanced scenario 29, Inventory Manager (#51, PRESETS.md): 10,000 stock lines in one windowed list, each with its
// month (opening, receipts, sales, adjustments, book closing, the month-end count and its variance), its value at cost,
// twelve months of stock flow, its status and whether it needs reordering, with the purchase order that would draft.
// Department and status filters, search and sorting are the grid's; the key figures sum every line. The API holds the
// lines (`/showcase-datasets/inventory-manager`), sorts, filters and searches them and sends a cursor page at a time;
// the window mounts only the lines in view. "Import" takes the month-end
// count sheet (CSV or Excel: a SKU and its count per line) and recounts each line it names, so its variance, value,
// status and reorder follow; "Needs reorder" is a one-press filter over the filter builder; and Views keeps the
// person's own arrangements of the list by name, in this browser.
//
// Left out, and why: department rails (`grouping`) and `totals` draw the analytics view, which the row window does not
// reach yet; typed receipts and counts need `editing()` and `validation()`, which the DataTable does not have (the
// Spreadsheet does).

import type { GridQuery } from "@repo/contracts";
import { type InventoryRow, InventoryRowSchema } from "@repo/contracts/showcase";
import type {
  CommitBatch,
  CommitOutcome,
  GridQuickFilter,
  ImportCommitter,
  ImportField,
  ImportRecordParser,
} from "@repo/ui-kit-logic";
import type { BadgeVariant } from "@repo/ui/components/badge";
import {
  analyticsCell,
  columnPinning,
  DataTable,
  filterBuilder,
  importing,
  infiniteScroll,
  inventoryPreset,
  quickFilters,
  savedViews,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridCommandBase,
  type GridFilterOption,
  type GridState,
  type GridQueryPort,
} from "@repo/ui/components/data-table";
import { cellRenderer } from "@repo/ui/components/data-table-cells/data-table-cells";
import * as React from "react";
import { z } from "zod";

import {
  type ShowcaseRowChangeInput,
  useShowcaseDatasetMeta,
  useShowcaseDatasetSource,
  useShowcaseRowCommands,
} from "@/features/showcase/application/showcase-dataset-source";
import { showcaseKpisOf } from "@/features/showcase/utils/showcase-presentation";

import { ScenarioKpiBand } from "./data-table-scenario-kit-16-30";

/** How many stock lines the page shows: the dataset's 10,000. */
export const INVENTORY_SIZE = 10_000;

/** The dataset of a list of `size` stock lines: the dataset's 10,000, or the API's variant of that size. */
export function inventoryDatasetOf(size: number): string {
  return size === INVENTORY_SIZE ? "inventory-manager" : `inventory-manager-${String(size)}`;
}

/** The stock lines in one cursor page. */
export const INVENTORY_PAGE_SIZE = 100;

/** The most SKUs one look-up asks for: the grid protocol's longest list. */
const SKUS_PER_LOOKUP = 100;

/** A stock line's id. */
function lineId(row: InventoryRow): string {
  return row.id;
}

/** Each department's badge tone, so a department reads the same on every line. */
const DEPARTMENT_TONES: ReadonlyMap<string, BadgeVariant> = new Map<string, BadgeVariant>([
  ["Homeware", "orange"],
  ["Kitchen", "red"],
  ["Pantry", "green"],
  ["Stationery", "blue"],
  ["Outdoor", "teal"],
]);

/** A department's badge tone; an unknown department is plain. */
export function departmentTone(department: string): BadgeVariant {
  return DEPARTMENT_TONES.get(department) ?? "secondary";
}

/** The departments, as the department filter offers them. */
const DEPARTMENTS: readonly GridFilterOption[] = [...DEPARTMENT_TONES.keys()].map((department: string): GridFilterOption => ({
  value: department,
  label: department,
}));

/** The statuses, as the status filter offers them. */
const STATUSES: readonly GridFilterOption[] = [
  { value: "in stock", label: "In stock" },
  { value: "low", label: "Low" },
  { value: "out of stock", label: "Out of stock" },
];

/** One line of the month-end count sheet: the SKU counted and how many units were found. */
export const StockCountSchema = z.object({ sku: z.string().min(1), monthEndCount: z.int().min(0) });

/** A line of the count sheet, once checked. */
export type StockCount = z.output<typeof StockCountSchema>;

/** What a column of the count sheet can fill: the SKU, and the count ("Counted" or "Qty" in most sheets). */
const COUNT_FIELDS: readonly ImportField[] = [
  { id: "sku", label: "SKU", type: "text", required: true },
  { id: "monthEndCount", label: "Month-end count", type: "number", required: true, aliases: ["counted", "count", "qty"] },
];

/**
 * A line recounted at `count` units: its variance against the book closing, its value at cost, whether it needs
 * reordering and the PO that would draft, and its status, by the dataset's own rules.
 */
export function recounted(row: InventoryRow, count: number): InventoryRow {
  const needsReorder = count <= row.reorderPoint;
  let status: InventoryRow["status"] = needsReorder ? "low" : "in stock";
  if (count === 0) status = "out of stock";
  return {
    ...row,
    monthEndCount: count,
    countVariance: count - row.closing,
    stockValue: count * row.unitCost,
    needsReorder,
    poValue: needsReorder ? row.reorderQuantity * row.unitCost : 0,
    status,
  };
}

/** The lines after `counts`: each line whose SKU is counted takes its count, and the rest stay as they are. */
export function linesAfterCounts(rows: readonly InventoryRow[], counts: readonly StockCount[]): readonly InventoryRow[] {
  const bySku = new Map(counts.map((count: StockCount): [string, number] => [count.sku, count.monthEndCount]));
  return rows.map((row: InventoryRow): InventoryRow => {
    const count = bySku.get(row.sku);
    return count === undefined ? row : recounted(row, count);
  });
}

/** The query that finds the lines of `skus`, in one page. */
export function linesOfSkusQuery(skus: readonly string[]): GridQuery {
  return {
    sorting: [],
    filter: {
      kind: "group",
      combinator: "and",
      children: [{ kind: "condition", field: "sku", operator: "in", values: [...skus] }],
    },
    search: "",
    pagination: { kind: "offset", pageIndex: 0, pageSize: SKUS_PER_LOOKUP },
    grouping: [],
  };
}

/** `items` in runs of `size`. */
function runsOf<TItem>(items: readonly TItem[], size: number): TItem[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, run: number): TItem[] =>
    items.slice(run * size, (run + 1) * size),
  );
}

/**
 * The count sheet's committer: it finds the lines of the counted SKUs through `lookup` (the API), refuses a count for
 * a SKU no line has with its row number, and sends the recounted lines to `send` (the API keeps them).
 */
export function stockCountCommitter(
  lookup: (skus: readonly string[]) => Promise<readonly InventoryRow[]>,
  send: (lines: readonly InventoryRow[]) => Promise<void>,
): ImportCommitter<StockCount> {
  return {
    supportsAtomic: true,
    commit: async (batch: CommitBatch<StockCount>): Promise<CommitOutcome> => {
      const skus = [...new Set(batch.records.map((entry): string => entry.record.sku))];
      const found = (await Promise.all(runsOf(skus, SKUS_PER_LOOKUP).map(lookup))).flat();
      const known = new Set(found.map((row: InventoryRow): string => row.sku));
      const kept = batch.records.filter((entry): boolean => known.has(entry.record.sku));
      const rejected = batch.records
        .filter((entry): boolean => !known.has(entry.record.sku))
        .map((entry) => ({ sourceRow: entry.sourceRow, message: `No stock line has the SKU ${entry.record.sku}.` }));
      const lines = linesAfterCounts(
        found,
        kept.map((entry): StockCount => entry.record),
      );
      if (lines.length > 0) await send(lines);
      return { kind: "committed", rejected };
    },
  };
}

/** The lines of `skus`, read through the table's own source; none when the API refuses the ask. */
export async function linesOfSkus(
  source: Pick<GridQueryPort<InventoryRow>, "load">,
  skus: readonly string[],
): Promise<readonly InventoryRow[]> {
  const page = await source.load(linesOfSkusQuery(skus), {});
  return page.ok ? page.value.rows : [];
}

/** A recount sent to the API: the recounted lines of a dataset. */
export interface RecountCommand extends GridCommandBase<"recount"> {
  readonly datasetId: string;
  readonly lines: readonly InventoryRow[];
}

/** What the API is asked to change for a recount: each line's count and what follows from it, whatever its version. */
export function recountChanges(command: RecountCommand): readonly ShowcaseRowChangeInput[] {
  return command.lines.map((line: InventoryRow): ShowcaseRowChangeInput => ({
    datasetId: command.datasetId,
    rowId: line.id,
    changes: {
      monthEndCount: line.monthEndCount,
      countVariance: line.countVariance,
      stockValue: line.stockValue,
      needsReorder: line.needsReorder,
      poValue: line.poValue,
      status: line.status,
    },
    version: null,
  }));
}

/** The lines that need reordering, as a one-press filter. */
const NEEDS_REORDER: GridQuickFilter = {
  id: "needs-reorder",
  label: "Needs reorder",
  node: { kind: "condition", field: "needsReorder", operator: "eq", value: true },
};

/** A count of units, right-aligned. */
function units(
  id: "opening" | "receipts" | "sales" | "adjustments" | "closing" | "monthEndCount",
  header: string,
): DataTableColumnDef<InventoryRow> {
  return {
    accessorKey: id,
    header,
    size: 110,
    cell: analyticsCell(cellRenderer<InventoryRow, "number">("number", {})),
    meta: { label: header, align: "end" },
  };
}

/** The list's columns: the SKU pinned at the start, what the line is, its month, its money, and what to do next. */
const COLUMNS: readonly DataTableColumnDef<InventoryRow>[] = [
  { accessorKey: "sku", header: "SKU", size: 130, meta: { label: "SKU" } },
  { accessorKey: "name", header: "Item", size: 220, meta: { label: "Item" } },
  {
    accessorKey: "department",
    header: "Department",
    size: 130,
    cell: analyticsCell(
      cellRenderer<InventoryRow, "badge">("badge", {
        variantFor: (row: InventoryRow): BadgeVariant => departmentTone(row.department),
      }),
    ),
    meta: { label: "Department" },
  },
  { accessorKey: "supplier", header: "Supplier", size: 220, meta: { label: "Supplier" } },
  {
    id: "month",
    header: "This month (units)",
    columns: [
      units("opening", "Opening"),
      units("receipts", "Receipts"),
      units("sales", "Sales"),
      units("adjustments", "Adjustments"),
      units("closing", "Book closing"),
      units("monthEndCount", "Counted"),
      {
        accessorKey: "countVariance",
        header: "Variance",
        size: 110,
        cell: analyticsCell(cellRenderer<InventoryRow, "trend">("trend", { unit: "number", polarity: "neutral" })),
        meta: { label: "Variance", align: "end" },
      },
    ],
  },
  {
    accessorKey: "unitCost",
    header: "Unit cost",
    size: 120,
    cell: analyticsCell(cellRenderer<InventoryRow, "currency">("currency", { currency: "MYR" })),
    meta: { label: "Unit cost", align: "end" },
  },
  {
    accessorKey: "stockValue",
    header: "Stock value",
    size: 140,
    cell: analyticsCell(cellRenderer<InventoryRow, "currency">("currency", { currency: "MYR" })),
    meta: { label: "Stock value", align: "end" },
  },
  {
    accessorKey: "stockFlow",
    header: "Stock flow, 12 months",
    size: 160,
    enableSorting: false,
    enableGlobalFilter: false,
    cell: analyticsCell(
      cellRenderer<InventoryRow, "sparkline">("sparkline", {
        variant: "bars",
        points: (row: InventoryRow): readonly number[] => row.stockFlow,
        format: { maximumFractionDigits: 0 },
      }),
    ),
    meta: { label: "Stock flow, 12 months" },
  },
  {
    accessorKey: "status",
    header: "Status",
    size: 130,
    cell: analyticsCell(
      cellRenderer<InventoryRow, "status">("status", {
        options: [
          { value: "in stock", label: "In stock", tone: "success" },
          { value: "low", label: "Low", tone: "warning" },
          { value: "out of stock", label: "Out of stock", tone: "danger" },
        ],
      }),
    ),
    meta: { label: "Status" },
  },
  {
    accessorKey: "needsReorder",
    header: "Reorder",
    size: 120,
    enableGlobalFilter: false,
    cell: analyticsCell(
      cellRenderer<InventoryRow, "check">("check", {
        goodAnswer: "no",
        labels: { yes: "Reorder", no: "Stocked" },
        showLabel: true,
      }),
    ),
    meta: { label: "Reorder" },
  },
  {
    accessorKey: "poValue",
    header: "PO draft",
    size: 130,
    cell: analyticsCell(cellRenderer<InventoryRow, "currency">("currency", { currency: "MYR" })),
    meta: { label: "PO draft", align: "end" },
  },
];

/**
 * The inventory preset with department and status filters, and the SKU pinned while the rest scroll; the filter
 * builder with "Needs reorder" as a quick filter; the person's saved views; and the count sheet's import, saved
 * through `counts` (`parsers` read the file on the page where given, in a Web Worker otherwise).
 */
function inventoryFeatures(
  counts: ImportCommitter<StockCount>,
  parsers: readonly ImportRecordParser[] | undefined,
): readonly DataTableFeature[] {
  // TODO(#51 follow-up): savedViews() starts empty for each person and takes no views to seed it with, so the reorder
  // view is the "Needs reorder" quick filter, which anyone can save as a view of their own.
  return [
    ...inventoryPreset({
      filtering: {
        columns: {
          department: { kind: "select", label: "Department", options: DEPARTMENTS },
          status: { kind: "select", label: "Status", options: STATUSES },
        },
      },
    }),
    infiniteScroll(),
    columnPinning(),
    filterBuilder({
      columns: {
        needsReorder: { kind: "boolean", label: "Needs reorder" },
        department: { kind: "enum", options: DEPARTMENTS },
        status: { kind: "enum", options: STATUSES },
        monthEndCount: { kind: "number", label: "Month-end count" },
        countVariance: { kind: "number", label: "Variance" },
        supplier: { kind: "text" },
      },
    }),
    quickFilters({ quickFilters: [NEEDS_REORDER] }),
    savedViews({ gridId: "showcase-data-table-scenario-29" }),
    importing({
      schema: StockCountSchema,
      fields: COUNT_FIELDS,
      keyFields: ["sku"],
      formats: ["text", "xlsx"],
      mode: "partial",
      onImport: counts,
      ...(parsers === undefined ? {} : { parsers }),
    }),
  ];
}

/**
 * Opens with the SKU frozen at the start; the API sends the lines a cursor page at a time, appended as the reader
 * scrolls.
 */
const INITIAL_STATE: Partial<GridState> = {
  pagination: { kind: "cursor", cursor: null, pageSize: INVENTORY_PAGE_SIZE },
  columnPinning: { start: ["sku"], end: [] },
};

/** The props of the example: how many lines it makes, and, in a test, the parsers that read a count sheet. */
export interface DataTableScenario29Props {
  readonly size?: number;
  readonly importParsers?: readonly ImportRecordParser[];
}

/**
 * `size` stock lines (the page shows 10,000) under the key figures: stock value, lines to reorder, the PO draft against
 * its budget. A test takes a few hundred lines; the window keeps any size smooth. "Import" recounts the lines a count
 * sheet names; "Needs reorder" shows only the lines to reorder; Views keeps an arrangement by name.
 */
export function DataTableScenario29Example({
  size = INVENTORY_SIZE,
  importParsers,
}: DataTableScenario29Props): React.JSX.Element {
  const datasetId = inventoryDatasetOf(size);
  const source = useShowcaseDatasetSource(datasetId, InventoryRowSchema);
  const kpis = showcaseKpisOf(useShowcaseDatasetMeta(datasetId).kpis);
  const recounts = useShowcaseRowCommands(recountChanges);
  const [features] = React.useState((): readonly DataTableFeature[] =>
    inventoryFeatures(
      stockCountCommitter(
        async (skus: readonly string[]): Promise<readonly InventoryRow[]> => linesOfSkus(source, skus),
        async (lines: readonly InventoryRow[]): Promise<void> => {
          await recounts.execute({ type: "recount", commandId: crypto.randomUUID(), datasetId, lines }, {});
        },
      ),
      importParsers,
    ),
  );
  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      <ScenarioKpiBand kpis={kpis} label="Stock position" />
      <DataTable
        source={source}
        columns={COLUMNS}
        getRowId={lineId}
        features={features}
        initialState={INITIAL_STATE}
        aria-label="Stock lines"
      />
    </div>
  );
}
