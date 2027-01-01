// Cell editing (spec §5.7): purchase order lines edited in place, each change a `cell.edit` command to a pretend server
// that answers after a moment. The cell shows the new value at once with a faint "saving" mark, and its row flashes
// when the answer comes. The server refuses more than 500 units (the cell goes back, with the reason on it), and the
// first price change on PO-1003 meets a change someone else made (the cell shows theirs). Undo and Redo, in the toolbar
// or with Cmd/Ctrl+Z and Cmd/Ctrl+Shift+Z, send the earlier value back as new commands.

import {
  gridApplied,
  gridConflict,
  gridRejected,
  type GridCellEditCommand,
  type GridCommandPort,
  type GridCommandResult,
} from "@repo/ui-kit-logic";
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

import { DataTableFrame } from "./data-table-frame";

/** One purchase order line. Money is in sen (MYR minor units); the due date is an instant in epoch milliseconds. */
export interface OrderLine {
  readonly id: string;
  readonly item: string;
  readonly supplier: string;
  readonly quantity: number;
  readonly unitPrice: number;
  readonly discount: number;
  readonly due: number;
  readonly tags: readonly string[];
  readonly urgent: boolean;
}

/** The most units one line may order before a manager must approve it. */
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

export const ORDER_LINES: readonly OrderLine[] = [
  {
    id: "PO-1001",
    item: "Steel brackets",
    supplier: "acme",
    quantity: 120,
    unitPrice: 18_50,
    discount: 5,
    due: Date.UTC(2027, 0, 18, 2),
    tags: ["bulk"],
    urgent: false,
  },
  {
    id: "PO-1002",
    item: "Glass panels",
    supplier: "globex",
    quantity: 40,
    unitPrice: 320_00,
    discount: 0,
    due: Date.UTC(2027, 0, 22, 2),
    tags: ["fragile", "imported"],
    urgent: true,
  },
  {
    id: "PO-1003",
    item: "Control boards",
    supplier: "initech",
    quantity: 25,
    unitPrice: 2_380_00,
    discount: 12.5,
    due: Date.UTC(2027, 1, 3, 2),
    tags: ["imported"],
    urgent: false,
  },
  {
    id: "PO-1004",
    item: "Cable ties",
    supplier: "northwind",
    quantity: 480,
    unitPrice: 1_20,
    discount: 10,
    due: Date.UTC(2027, 0, 12, 2),
    tags: ["bulk", "recurring"],
    urgent: false,
  },
  {
    id: "PO-1005",
    item: "Hydraulic pumps",
    supplier: "acme",
    quantity: 6,
    unitPrice: 5_640_00,
    discount: 0,
    due: Date.UTC(2027, 1, 14, 2),
    tags: [],
    urgent: true,
  },
];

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

/** How long the pretend server takes to answer, in ms. */
const ANSWER_DELAY_MS = 700;

/** The line with `columnId` set to `value`, when the column is one of the line's. */
function withValue(line: OrderLine, columnId: string, value: GridCellEditCommand["value"]): OrderLine {
  const parsed = z
    .object({
      item: z.string(),
      supplier: z.string(),
      quantity: z.number(),
      unitPrice: z.number(),
      discount: z.number(),
      due: z.number(),
      tags: z.array(z.string()).readonly(),
      urgent: z.boolean(),
    })
    .partial()
    .safeParse(Object.fromEntries([[columnId, value]]));
  return parsed.success ? { ...line, ...parsed.data } : line;
}

/**
 * A pretend server over `lines`: it refuses a quantity above the approval limit, meets the first price change on
 * PO-1003 with someone else's, and applies everything else. After each answer it hands back its lines, as a refetch
 * would.
 */
export function orderServer(
  initial: readonly OrderLine[],
  publish: (lines: readonly OrderLine[]) => void,
  delay: number = ANSWER_DELAY_MS,
): GridCommandPort<GridCellEditCommand> {
  let lines = initial;
  let raced = false;
  /** The answer to one command, and the lines after it. */
  const answer = (command: GridCellEditCommand): GridCommandResult => {
    if (command.columnId === "quantity" && z.number().gt(APPROVAL_LIMIT).safeParse(command.value).success) {
      return gridRejected(command.commandId, `more than ${String(APPROVAL_LIMIT)} units needs a manager's approval`);
    }
    if (command.rowId === CONFLICTING_LINE && command.columnId === "unitPrice" && !raced) {
      raced = true;
      lines = lines.map((line) => (line.id === CONFLICTING_LINE ? { ...line, unitPrice: THEIR_PRICE } : line));
      return gridConflict(
        command.commandId,
        [{ rowId: command.rowId, columnId: command.columnId, message: "Changed by Priya a moment ago" }],
        [{ rowId: command.rowId, columnId: command.columnId, server: THEIR_PRICE }],
      );
    }
    lines = lines.map((line) => (line.id === command.rowId ? withValue(line, command.columnId, command.value) : line));
    return gridApplied(command.commandId);
  };
  return {
    execute: (command: GridCellEditCommand): Promise<GridCommandResult> =>
      new Promise((resolve) => {
        globalThis.setTimeout((): void => {
          const result = answer(command);
          publish(lines);
          resolve(result);
        }, delay);
      }),
  };
}

/** A line's id. */
const idOf = (line: OrderLine): string => line.id;

/** The props of the example: how long its pretend server takes, which a test shortens. */
export interface DataTable34ExampleProps {
  readonly answerDelay?: number;
}

/** Purchase order lines edited in place, with a refused save, a conflict, and undo. */
export function DataTable34Example({ answerDelay = ANSWER_DELAY_MS }: DataTable34ExampleProps): React.JSX.Element {
  const [lines, setLines] = React.useState<readonly OrderLine[]>(ORDER_LINES);
  const [features] = React.useState((): readonly DataTableFeature[] => [
    sorting(),
    keyboardNavigation(),
    // A real table plugs its API in here instead: a GridCommandPort from createGridCommandAdapter over the update
    // endpoint (for the showcase datasets, PATCH /showcase-datasets/:id/rows/:rowId), in place of the pretend server.
    editing({ port: orderServer(ORDER_LINES, setLines, answerDelay), rowLabel: (row) => row.id }),
    mobileCards(),
  ]);
  return (
    <DataTableFrame
      title="Purchase order lines"
      description={`Double-click a cell, or press Enter on it, to edit. More than ${String(APPROVAL_LIMIT)} units is refused, and PO-1003's first price change meets someone else's.`}
    >
      <DataTable data={lines} columns={ORDER_COLUMNS} getRowId={idOf} aria-label="Purchase order lines" features={features} />
    </DataTableFrame>
  );
}
