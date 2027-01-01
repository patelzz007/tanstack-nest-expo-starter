// Advanced scenario 29, Inventory Manager (#51, PRESETS.md): 10,000 stock lines in one windowed list, each with its
// month (opening, receipts, sales, adjustments, book closing, the month-end count and its variance), its value at cost,
// twelve months of stock flow, its status and whether it needs reordering, with the purchase order that would draft.
// Department and status filters, search and sorting are the grid's; the key figures sum every line. The rows are made
// once, on first use, never at import, and the window mounts only the lines in view.
//
// Left out, and why: department rails (`grouping`) and `totals` draw the analytics view, which the row window does not
// reach yet; typed receipts and counts need `editing()` and `validation()`, which the DataTable does not have (the
// Spreadsheet does).

import type { BadgeVariant } from "@repo/ui/components/badge";
import {
  analyticsCell,
  columnPinning,
  DataTable,
  inventoryPreset,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridFilterOption,
} from "@repo/ui/components/data-table";
import { cellRenderer } from "@repo/ui/components/data-table-cells/data-table-cells";
import * as React from "react";

import { inventoryManagerDataset, type InventoryRow } from "@/features/showcase/sample-data/data-grid";

import { ScenarioKpiBand } from "./data-table-scenario-kit-16-30";

/** How many stock lines the page shows: the dataset's 10,000. */
export const INVENTORY_SIZE = 10_000;

/** The seeded stock lines by size, made on first use and kept, so a second visit does not make them again. */
const seeded = new Map<number, readonly InventoryRow[]>();

/** The first `size` seeded stock lines (the page's 10,000 unless asked), made the first time they are asked for. */
export function inventoryRows(size: number = INVENTORY_SIZE): readonly InventoryRow[] {
  const kept = seeded.get(size);
  if (kept !== undefined) return kept;
  const rows = inventoryManagerDataset.rows({ size }).toArray();
  seeded.set(size, rows);
  return rows;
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

// TODO(#51 wiring): importing({ formats: ["csv", "xlsx"] }) joins here, for the month-end counts.
// TODO(#51 wiring): quickFilters(), with the filterBuilder() it needs, joins here, with the reorder view (needsReorder) as a one-press filter.
// TODO(#51 wiring): savedViews() joins here, with the reorder view saved as a view.
/** The inventory preset with department and status filters, and the SKU pinned while the rest scroll. */
const FEATURES: readonly DataTableFeature[] = [
  ...inventoryPreset({
    filtering: {
      columns: {
        department: { kind: "select", label: "Department", options: DEPARTMENTS },
        status: { kind: "select", label: "Status", options: STATUSES },
      },
    },
  }),
  columnPinning(),
];

/**
 * `size` stock lines (the page shows 10,000) under the key figures: stock value, lines to reorder, the PO draft against
 * its budget. A test takes a few hundred lines; the window keeps any size smooth.
 */
export function DataTableScenario29Example({ size = INVENTORY_SIZE }: { readonly size?: number }): React.JSX.Element {
  const [rows] = React.useState((): readonly InventoryRow[] => inventoryRows(size));
  const kpis = React.useMemo(() => inventoryManagerDataset.kpis(rows), [rows]);
  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      <ScenarioKpiBand kpis={kpis} label="Stock position" />
      <DataTable
        data={rows}
        columns={COLUMNS}
        getRowId={inventoryManagerDataset.rowId}
        features={FEATURES}
        initialState={{ columnPinning: { start: ["sku"], end: [] } }}
        aria-label="Stock lines"
      />
    </div>
  );
}
