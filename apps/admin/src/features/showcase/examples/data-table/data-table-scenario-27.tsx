// Advanced scenario 27, Invoice Manager (#51, PRESETS.md): 120 receivables grouped by their next step, the most
// overdue step first, each with a twelve-month timeline, the day it is expected to be paid and how risky that is. An
// invoice's amount and balance are written in its own currency (MYR, SGD, USD, JPY with no minor unit, BHD with
// three); every subtotal, the grand total and the key figures are in ringgit, from the seeded `balanceMyr`. Sending a
// reminder or recording a payment changes the example's own rows, so the totals and key figures follow. The Export menu
// writes the invoices as a PDF or an Excel workbook.

import { type InvoiceRow, InvoiceRowSchema, SHOWCASE_CURRENCY } from "@repo/contracts/showcase";
import type { BadgeVariant } from "@repo/ui/components/badge";
import {
  aggregation,
  analytics,
  analyticsCell,
  DataTable,
  grouping,
  sorting,
  totals,
  type DataTableAnalyticsState,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridCommandBase,
  type GridState,
} from "@repo/ui/components/data-table";
import {
  cellRenderer,
  type DataTableCellAction,
  type StatusCellOption,
  type StripTile,
} from "@repo/ui/components/data-table-cells/data-table-cells";
import { toastMessage } from "@repo/ui/components/toast";
import * as React from "react";

import {
  type ShowcaseRowChangeInput,
  useShowcaseDatasetMeta,
  useShowcaseDatasetRowsForAnalytics,
  useShowcaseRowCommands,
} from "@/features/showcase/application/showcase-dataset-source";
import { showcaseKpisOf } from "@/features/showcase/utils/showcase-presentation";

import { dataTableKpis, kpisOverRows } from "./data-table-scenario-kit-16-30";
import { exportingTo, type ExampleExportProps } from "./data-table-scenario-parts";

/** The dataset the scenario reads: 60 invoices, on the API. */
export const INVOICE_DATASET = "invoice-manager-60";

/** A row's id. */
function invoiceId(row: InvoiceRow): string {
  return row.id;
}

/** The step that opens first: the invoices to escalate; the other steps start as closed rails with their subtotals. */
export const OPEN_STEP = "Escalate";

/** Each next step's badge tone, from waiting to escalating. */
const STEP_TONES: ReadonlyMap<string, BadgeVariant> = new Map<string, BadgeVariant>([
  ["Awaiting payment", "secondary"],
  ["Send reminder", "blue"],
  ["Call customer", "yellow"],
  ["Agree a plan", "orange"],
  ["Escalate", "red"],
]);

/** A next step's badge tone; an unknown step is plain. */
export function stepTone(step: string): BadgeVariant {
  return STEP_TONES.get(step) ?? "secondary";
}

/** The id the grouping gives a top-level group: the JSON list of its keys, each written `v` and the value. */
export function groupIdOf(key: string): string {
  return JSON.stringify([`v${key}`]);
}

/** One month of an invoice's timeline as a tile: its words, tone and fill, so a mark is never told by colour alone. */
export function timelineTile(mark: number): StripTile {
  switch (mark) {
    case 1:
      return { label: "Open", tone: "info", fill: "soft" };
    case 2:
      return { label: "Falls due", tone: "warning", fill: "solid" };
    case 3:
      return { label: "Expected payment", tone: "success", fill: "solid" };
    default:
      return { label: "Not open", tone: "muted", fill: "outline" };
  }
}

/** The risk of being paid late, in words and tone. */
const RISK_OPTIONS: readonly StatusCellOption[] = [
  { value: "low", label: "Low", tone: "success" },
  { value: "medium", label: "Medium", tone: "warning" },
  { value: "high", label: "High", tone: "danger" },
];

/** An invoice with its payment recorded: nothing left to pay, no risk, waiting on nothing but the bank. */
export function paid(row: InvoiceRow): InvoiceRow {
  return { ...row, balance: 0, balanceMyr: 0, risk: "low", nextStep: "Awaiting payment" };
}

/** A payment recorded against an invoice. */
export interface RecordPaymentCommand extends GridCommandBase<"record-payment"> {
  readonly rowId: string;
}

/** What the API is asked to change when a payment is recorded: the fields `paid` sets, whatever the version. */
export function paymentChanges(command: RecordPaymentCommand): readonly ShowcaseRowChangeInput[] {
  return [
    {
      datasetId: INVOICE_DATASET,
      rowId: command.rowId,
      changes: { balance: 0, balanceMyr: 0, risk: "low", nextStep: "Awaiting payment" },
      version: null,
    },
  ];
}

/** What the rows' actions do: remind a customer, or record a payment. */
export interface InvoiceHandlers {
  readonly remind: (row: InvoiceRow) => void;
  readonly recordPayment: (row: InvoiceRow) => void;
  /** Whether a reminder has gone out for this invoice already. */
  readonly reminded: (row: InvoiceRow) => boolean;
}

/** The rows' actions: a reminder for an unpaid invoice not yet reminded, and recording a payment for any unpaid one. */
export function invoiceActions(handlers: InvoiceHandlers): DataTableCellAction<InvoiceRow>[] {
  return [
    {
      id: "remind",
      label: "Send reminder",
      isAvailable: (row: InvoiceRow): boolean => row.balance > 0 && !handlers.reminded(row),
      onSelect: handlers.remind,
    },
    {
      id: "pay",
      label: "Record payment",
      isAvailable: (row: InvoiceRow): boolean => row.balance > 0,
      onSelect: handlers.recordPayment,
    },
  ];
}

/** The amount of an invoice in its own currency. */
const OWN_CURRENCY = cellRenderer<InvoiceRow, "currency">("currency", {
  currency: SHOWCASE_CURRENCY,
  currencyFor: (row: InvoiceRow): string => row.currency,
});

/** The ledger's columns, the last one the rows' actions. */
export function invoiceColumns(handlers: InvoiceHandlers): DataTableColumnDef<InvoiceRow>[] {
  return [
    {
      accessorKey: "id",
      header: "Invoice",
      cell: analyticsCell(cellRenderer<InvoiceRow, "text">("text", {})),
      meta: { label: "Invoice" },
    },
    {
      accessorKey: "customer",
      header: "Customer",
      cell: analyticsCell(cellRenderer<InvoiceRow, "text">("text", {})),
      meta: { label: "Customer" },
    },
    {
      accessorKey: "nextStep",
      header: "Next step",
      cell: analyticsCell(
        cellRenderer<InvoiceRow, "badge">("badge", { variantFor: (row: InvoiceRow): BadgeVariant => stepTone(row.nextStep) }),
      ),
      meta: { label: "Next step" },
    },
    {
      accessorKey: "currency",
      header: "Currency",
      cell: analyticsCell(cellRenderer<InvoiceRow, "badge">("badge", { variant: "outline" })),
      meta: { label: "Currency" },
    },
    { accessorKey: "amount", header: "Amount", cell: analyticsCell(OWN_CURRENCY), meta: { label: "Amount", align: "end" } },
    { accessorKey: "balance", header: "Balance", cell: analyticsCell(OWN_CURRENCY), meta: { label: "Balance", align: "end" } },
    {
      accessorKey: "balanceMyr",
      header: "Balance, MYR",
      cell: analyticsCell(cellRenderer<InvoiceRow, "currency">("currency", { currency: SHOWCASE_CURRENCY })),
      meta: { label: "Balance in ringgit", align: "end" },
    },
    {
      accessorKey: "dueAt",
      header: "Due",
      cell: analyticsCell(cellRenderer<InvoiceRow, "date">("date", {})),
      meta: { label: "Due" },
    },
    {
      accessorKey: "expectedPayAt",
      header: "Expected",
      cell: analyticsCell(cellRenderer<InvoiceRow, "date">("date", {})),
      meta: { label: "Expected payment" },
    },
    {
      accessorKey: "expectedDaysLate",
      header: "Days late",
      cell: analyticsCell(cellRenderer<InvoiceRow, "number">("number", { format: { signDisplay: "exceptZero" } })),
      meta: { label: "Days late", align: "end" },
    },
    {
      accessorKey: "risk",
      header: "Risk",
      cell: analyticsCell(cellRenderer<InvoiceRow, "status">("status", { options: RISK_OPTIONS })),
      meta: { label: "Risk" },
    },
    {
      accessorKey: "timeline",
      header: "Jan–Dec",
      cell: analyticsCell(
        cellRenderer<InvoiceRow, "strip">("strip", {
          tiles: (row: InvoiceRow): StripTile[] => row.timeline.map(timelineTile),
        }),
      ),
      enableSorting: false,
      meta: { label: "Timeline" },
    },
    {
      id: "actions",
      header: "Actions",
      cell: analyticsCell(cellRenderer<InvoiceRow, "action">("action", { actions: invoiceActions(handlers) })),
      enableSorting: false,
      meta: { label: "Actions" },
    },
  ];
}

/**
 * The next steps as sections, the most overdue first, each with its ringgit subtotal in its header row and the grand
 * total under the ledger; the key figures above; and the Export menu, saving to `exportSink` when one is given.
 */
function invoiceFeatures(exportSink: ExampleExportProps["exportSink"]): readonly DataTableFeature[] {
  return [
    sorting(),
    grouping({ columns: ["nextStep", "currency", "risk"] }),
    aggregation({
      measures: [
        { column: "balanceMyr", kind: "money", currency: SHOWCASE_CURRENCY, aggregations: ["sum"] },
        { column: "expectedDaysLate", aggregations: ["average"], format: { type: "number", maximumFractionDigits: 0 } },
      ],
    }),
    totals(),
    analytics({ chart: false }),
    // TODO(#51 follow-up): exporting() reads the table's rows, not the analytics view's sections, so the file lists
    // the invoices without the next-step sections, their ringgit subtotals or the grand total.
    exportingTo(exportSink, { title: "Invoices", formats: ["pdf", "xlsx"] }),
  ];
}

/** Inside a step, the largest ringgit balance first. */
const INITIAL_STATE: Partial<GridState> = { sorting: [{ id: "balanceMyr", desc: true }] };

/** One section per next step, the one expected to be paid latest first; only the invoices to escalate start open. */
const INITIAL_ANALYTICS: Partial<DataTableAnalyticsState> = {
  grouping: [
    {
      column: "nextStep",
      sort: { by: "aggregate", column: "expectedDaysLate", aggregator: "average", direction: "desc" },
    },
  ],
  groupExpansion: { default: "collapsed", except: [groupIdOf(OPEN_STEP)] },
};

/** The ledger under its key figures, in ringgit; its actions send reminders and record payments; Export writes it. */
export function DataTableScenario27Example({ exportSink }: ExampleExportProps = {}): React.JSX.Element {
  // analytics: wired by the analytics track. The grouping by risk and the totals still run in the browser, over every row, until the
  // analytics track gives this table a server port.
  const stored = useShowcaseDatasetRowsForAnalytics(INVOICE_DATASET, InvoiceRowSchema);
  const kpis = showcaseKpisOf(useShowcaseDatasetMeta(INVOICE_DATASET).kpis);
  const [features] = React.useState((): readonly DataTableFeature[] => invoiceFeatures(exportSink));
  const payments = useShowcaseRowCommands(paymentChanges);
  const [paidIds, setPaidIds] = React.useState<ReadonlySet<string>>(new Set());
  const rows = React.useMemo(
    (): readonly InvoiceRow[] => stored.map((row: InvoiceRow): InvoiceRow => (paidIds.has(row.id) ? paid(row) : row)),
    [stored, paidIds],
  );
  const [reminded, setReminded] = React.useState<ReadonlySet<string>>(new Set());
  const [lastAction, setLastAction] = React.useState("");

  const columns = React.useMemo(
    (): DataTableColumnDef<InvoiceRow>[] =>
      invoiceColumns({
        reminded: (row: InvoiceRow): boolean => reminded.has(row.id),
        remind: (row: InvoiceRow): void => {
          setReminded((previous) => new Set([...previous, row.id]));
          const message = `Reminder sent to ${row.customer} for ${row.id}.`;
          setLastAction(message);
          toastMessage.success({ title: "Reminder sent", description: message });
        },
        recordPayment: (row: InvoiceRow): void => {
          setPaidIds((previous) => new Set([...previous, row.id]));
          void payments.execute({ type: "record-payment", commandId: crypto.randomUUID(), rowId: row.id }, {});
          const message = `Payment recorded for ${row.id}; it now waits on the bank.`;
          setLastAction(message);
          toastMessage.success({ title: "Payment recorded", description: message });
        },
      }),
    [reminded, payments],
  );

  return (
    <div className="flex w-full min-w-0 flex-col gap-2">
      <DataTable
        data={rows}
        columns={columns}
        getRowId={invoiceId}
        features={features}
        initialState={INITIAL_STATE}
        initialAnalyticsState={INITIAL_ANALYTICS}
        kpis={dataTableKpis(kpisOverRows(kpis, rows))}
        aria-label="Invoice manager"
      />
      <p role="status" className="min-h-5 text-sm text-muted-foreground">
        {lastAction}
      </p>
    </div>
  );
}
