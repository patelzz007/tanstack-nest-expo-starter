// Cell editing (spec §5.7): purchase order lines (`purchase-order-lines` on the API) edited in place, each change a
// `cell.edit` command sent as a change of the row. The cell shows the new value at once with a faint "saving" mark, and
// its row flashes when the answer comes. The API refuses more than 500 units, a manager's to approve (the cell goes
// back, with the reason on it), and the first price change on PO-1003 meets a change someone else made (the cell shows
// theirs). Undo and Redo, in the toolbar or with Cmd/Ctrl+Z and Cmd/Ctrl+Shift+Z, send the earlier value back as new
// commands.

import { PurchaseOrderLineRowSchema, type PurchaseOrderLineRow } from "@repo/contracts/showcase";
import { gridConflict, type GridCellEditCommand, type GridCommandPort, type GridCommandResult } from "@repo/ui-kit-logic";
import {
  DataTable,
  editing,
  keyboardNavigation,
  mobileCards,
  sorting,
  type DataTableColumnDef,
  type DataTableFeature,
} from "@repo/ui/components/data-table";
import {
  cellEditor,
  ChipsCell,
  CurrencyCell,
  DateCell,
  NumberCell,
  PercentageCell,
  StatusCell,
  type StatusCellOption,
} from "@repo/ui/components/data-table-cells/data-table-cells";
import * as React from "react";
import { z } from "zod";

import {
  type ShowcaseRowWrite,
  useShowcaseDatasetSource,
  useShowcaseRowCommands,
} from "@/features/showcase/application/showcase-dataset-source";

import { DataTableFrame } from "./data-table-frame";

/** One purchase order line. Money is in sen (MYR minor units); the due date is an instant in epoch milliseconds. */
export type OrderLine = PurchaseOrderLineRow;

/** The API's purchase order lines, which only this example edits. */
export const PURCHASE_LINES_DATASET = "purchase-order-lines";

/** The most units one line may order before a manager must approve it; the API keeps the rule. */
export const APPROVAL_LIMIT = 500;

/** The line whose first price change meets someone else's. */
export const CONFLICTING_LINE = "PO-1003";

/** The price someone else set on that line meanwhile, in sen. */
export const THEIR_PRICE = 2_450_00;

const SUPPLIERS: readonly StatusCellOption[] = [
  { value: "northwind", label: "Northwind", tone: "info" },
  { value: "acme", label: "Acme Supply", tone: "neutral" },
  { value: "globex", label: "Globex", tone: "success" },
  { value: "initech", label: "Initech", tone: "warning" },
];

const TAGS = [
  { value: "fragile", label: "Fragile" },
  { value: "bulk", label: "Bulk" },
  { value: "imported", label: "Imported" },
  { value: "recurring", label: "Recurring" },
] satisfies readonly { readonly value: string; readonly label: string }[];

const TAG_LABELS: ReadonlyMap<string, string> = new Map(TAGS.map((tag) => [tag.value, tag.label]));

/** The chips of a line's tags, each by its label (a tag the list does not know, as it is). */
export function tagChips(tags: readonly string[]): readonly { readonly label: string }[] {
  return tags.map((tag) => ({ label: TAG_LABELS.get(tag) ?? tag }));
}

const TagsSchema = z.array(z.string()).readonly().catch([]);

/** The columns: every one but the line's number edits in place, each with the kit's editor for its kind. */
export const ORDER_COLUMNS: readonly DataTableColumnDef<OrderLine>[] = [
  { accessorKey: "id", header: "Line", size: 110 },
  {
    accessorKey: "item",
    header: "Item",
    size: 200,
    meta: { editor: cellEditor("text", { maxLength: 60 }), validate: { schema: z.string().min(2).max(60) } },
  },
  {
    accessorKey: "supplier",
    header: "Supplier",
    size: 160,
    meta: { editor: cellEditor("select", { options: SUPPLIERS }), validate: { schema: z.string() } },
    cell: ({ row, getValue }) => <StatusCell row={row.original} value={getValue<string>()} config={{ options: SUPPLIERS }} />,
  },
  {
    accessorKey: "quantity",
    header: "Qty",
    size: 100,
    meta: {
      align: "end",
      editor: cellEditor("number", { integer: true }),
      validate: { schema: z.number().int().min(1).max(10_000) },
    },
    cell: ({ row, getValue }) => <NumberCell row={row.original} value={getValue<number>()} config={{}} />,
  },
  {
    accessorKey: "unitPrice",
    header: "Unit price",
    size: 140,
    meta: { align: "end", editor: cellEditor("money", { currency: "MYR" }), validate: { schema: z.number().min(1) } },
    cell: ({ row, getValue }) => <CurrencyCell row={row.original} value={getValue<number>()} config={{ currency: "MYR" }} />,
  },
  {
    accessorKey: "discount",
    header: "Discount",
    size: 110,
    meta: { align: "end", editor: cellEditor("percent", {}), validate: { schema: z.number().min(0).max(30) } },
    cell: ({ row, getValue }) => (
      <PercentageCell row={row.original} value={getValue<number>()} config={{ format: { maximumFractionDigits: 1 } }} />
    ),
  },
  {
    accessorKey: "due",
    header: "Due",
    size: 140,
    meta: { editor: cellEditor("date", {}), validate: { schema: z.number() } },
    cell: ({ row, getValue }) => <DateCell row={row.original} value={getValue<number>()} config={{}} />,
  },
  {
    accessorKey: "tags",
    header: "Tags",
    size: 200,
    enableSorting: false,
    meta: { editor: cellEditor("multiSelect", { options: TAGS }) },
    cell: ({ row, getValue }) => (
      <ChipsCell
        row={row.original}
        value={null}
        config={{
          chips: () => tagChips(TagsSchema.parse(getValue<readonly string[]>())),
          maxVisible: 2,
        }}
      />
    ),
  },
  { accessorKey: "urgent", header: "Urgent", size: 90, meta: { editor: cellEditor("boolean", {}) } },
];

/** The fields a cell edits, each read back through the line's schema (the tags as a list of their own, as a change sends it). */
const EditableLineSchema = PurchaseOrderLineRowSchema.omit({ id: true })
  .extend({ tags: z.array(z.string()) })
  .partial();

/** The change of the line a cell edit makes on the API, or `null` for a value that does not fit its column. */
export function lineWrites(command: GridCellEditCommand): readonly ShowcaseRowWrite[] | null {
  const changes = EditableLineSchema.safeParse(Object.fromEntries([[command.columnId, command.value]]));
  if (!changes.success || Object.keys(changes.data).length === 0) return null;
  return [
    { datasetId: PURCHASE_LINES_DATASET, rowId: command.rowId, columnId: command.columnId, changes: changes.data, version: null },
  ];
}

/** A refusal with the API's reason for the field edited, when it named one, so the cell says why. */
function withCellReason(command: GridCellEditCommand, result: GridCommandResult): GridCommandResult {
  if (result.kind !== "rejected") return result;
  const issue = result.issues.find((each): boolean => each.columnId === command.columnId);
  return issue === undefined ? result : { ...result, reason: issue.message };
}

/**
 * The API's port with someone else in it: the first price change of PO-1003 finds that Priya set the line's price a
 * moment before (her change is sent first, so the API holds her price), and answers a conflict that shows hers.
 * Every other command goes to the API as it is; a refusal carries the API's reason for the cell's field.
 */
export function withRacingColleague(port: GridCommandPort<GridCellEditCommand>): GridCommandPort<GridCellEditCommand> {
  let raced = false;
  return {
    execute: async (command, call): Promise<GridCommandResult> => {
      if (raced || command.rowId !== CONFLICTING_LINE || command.columnId !== "unitPrice") {
        return withCellReason(command, await port.execute(command, call));
      }
      raced = true;
      const theirs = await port.execute({ ...command, commandId: crypto.randomUUID(), value: THEIR_PRICE }, call);
      if (theirs.kind !== "applied") return theirs;
      return gridConflict(
        command.commandId,
        [{ rowId: command.rowId, columnId: command.columnId, message: "Changed by Priya a moment ago" }],
        [{ rowId: command.rowId, columnId: command.columnId, server: THEIR_PRICE }],
      );
    },
  };
}

/** A line's id. */
const idOf = (line: OrderLine): string => line.id;

/** Purchase order lines edited in place on the API, with a refused save, a conflict, and undo. */
export function DataTable34Example(): React.JSX.Element {
  const source = useShowcaseDatasetSource(PURCHASE_LINES_DATASET, PurchaseOrderLineRowSchema);
  const port = useShowcaseRowCommands(lineWrites);
  const features = React.useMemo(
    (): readonly DataTableFeature[] => [
      sorting(),
      keyboardNavigation(),
      // Each edit is a change of the row on the API (PATCH /showcase-datasets/purchase-order-lines/rows/:rowId).
      editing({ port: withRacingColleague(port), rowLabel: (row) => row.id }),
      mobileCards(),
    ],
    [port],
  );
  return (
    <DataTableFrame
      title="Purchase order lines"
      description={`Double-click a cell, or press Enter on it, to edit. More than ${String(APPROVAL_LIMIT)} units is refused, and PO-1003's first price change meets someone else's.`}
    >
      <DataTable source={source} columns={ORDER_COLUMNS} getRowId={idOf} aria-label="Purchase order lines" features={features} />
    </DataTableFrame>
  );
}
