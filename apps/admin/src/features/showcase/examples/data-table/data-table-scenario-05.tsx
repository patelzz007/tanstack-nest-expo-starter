// ReUI Advanced scenario 5, Wholesale Onboarding (PRESETS.md §5): 24 wholesale applications in a review queue, each
// opening onto the doors (outlets) it would supply, with its decision, terms, four checks, the credit asked for and
// the limit offered, a risk score and when it arrived. Tick applications to approve or hold them together; a row's
// menu approves, holds or declines one; Undo reverts the last decision. An application's decision and terms pick from
// their cells and its credit limit is typed in, refused below zero or above the credit asked for. A side sheet opens
// an application on four tabs, and the queue tiles above count the applications the search and the queue leave. One
// preset per queue narrows the queue to it, and the Export menu writes the queue shown as CSV.
//
// The plain path, through `reviewQueuePreset`: a review queue is records with selection, bulk and row actions, tree
// rows and a side sheet, which only the plain table has. Every application fits one page, so the table has no pages
// and a bulk action names its rows one by one. The queue presets are quick filters over the filter builder's tree,
// which `quickFilters()` needs; the tree tests each application's own line and keeps its doors under it.

import {
  SHOWCASE_CURRENCY,
  type WholesaleApplicationRow,
  WholesaleApplicationRowSchema,
  WholesaleQueueSchema,
} from "@repo/contracts/showcase";
import type { CellTone, GridEditRule, GridRecordTarget } from "@repo/ui-kit-logic";
import type { BadgeVariant } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  analyticsCell,
  DataTable,
  type DataTableCellEdit,
  editing,
  filterBuilder,
  quickFilters,
  reviewQueuePreset,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridBulkActionCommand,
  type GridRowActionCommand,
  type GridRowLabel,
  type GridState,
  type RowAction,
} from "@repo/ui/components/data-table";
import {
  cellEditor,
  cellRenderer,
  CheckCell,
  CurrencyCell,
  DateCell,
  ProgressCell,
  StatusCell,
  type DataTableEditRow,
  type StatusCellOption,
} from "@repo/ui/components/data-table-cells/data-table-cells";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@repo/ui/components/tabs";
import * as React from "react";
import { z } from "zod";

import {
  useShowcaseDatasetMeta,
  useShowcaseDatasetRowsForAnalytics,
} from "@/features/showcase/application/showcase-dataset-source";
import { type ShowcaseKpi, showcaseKpisOf } from "@/features/showcase/utils/showcase-presentation";

import { kpisOverRows } from "./data-table-scenario-kit-16-30";
import {
  choicePresets,
  exportingTo,
  localCommandPort,
  scenarioKpiBand,
  withRecord,
  type ExampleExportProps,
} from "./data-table-scenario-parts";

/** The dataset the scenario reads: the 24 applications, on the API. */
export const WHOLESALE_DATASET = "wholesale-onboarding";

/** An application's decision. */
type Decision = WholesaleApplicationRow["decision"];

/** The four checks, in the table's order, with their column headers. */
const CHECKS = [
  { id: "registration", header: "Registration", label: "Company registration" },
  { id: "bankReference", header: "Bank", label: "Bank reference" },
  { id: "tradeReference", header: "Trade", label: "Trade reference" },
  { id: "halal", header: "Halal", label: "Halal certificate" },
];

/** One line of the queue, read back through its schema: an application, or one door it would supply (`door`). */
export const OnboardingLineSchema = z.object({
  id: z.string(),
  application: WholesaleApplicationRowSchema,
  door: WholesaleApplicationRowSchema.shape.doors.element.nullable(),
});

/** One line of the queue, as its schema reads it. */
export type OnboardingRecord = z.output<typeof OnboardingLineSchema>;

/** One line of the queue, with its doors as sub-rows. */
export interface OnboardingLine extends OnboardingRecord {
  readonly doors: readonly OnboardingLine[];
}

/** An application's line, its doors below it. */
export function lineOf(application: WholesaleApplicationRow): OnboardingLine {
  return {
    id: application.id,
    application,
    door: null,
    doors: application.doors.map((door): OnboardingLine => ({ id: door.id, application, door, doors: [] })),
  };
}

/** A field of an application, on its own line only: a door's line leaves it empty. */
function own<TValue>(read: (application: WholesaleApplicationRow) => TValue): (line: OnboardingLine) => TValue | null {
  return (line: OnboardingLine): TValue | null => (line.door === null ? read(line.application) : null);
}

/** The decisions and their tones. */
const DECISIONS: readonly StatusCellOption[] = [
  { value: "pending", label: "Pending", tone: "info" },
  { value: "approved", label: "Approved", tone: "success" },
  { value: "hold", label: "On hold", tone: "warning" },
  { value: "declined", label: "Declined", tone: "danger" },
];

/** Each queue's badge. */
export function queueVariant(line: OnboardingLine): BadgeVariant {
  switch (line.application.queue) {
    case "New":
      return "info-light";
    case "Credit check":
      return "warning-light";
    case "Awaiting documents":
      return "focus-light";
    case "Ready":
      return "success-light";
  }
}

/** The queues, in the order an application moves through them, as the filter builder and the queue presets offer. */
const QUEUES = ["New", "Credit check", "Awaiting documents", "Ready"].map((queue) => ({ value: queue, label: queue }));

/** The tone of a risk score: low, moderate or high. */
export function riskTone(application: WholesaleApplicationRow): CellTone {
  if (application.riskScore >= 70) return "danger";
  return application.riskScore >= 40 ? "warning" : "success";
}

/** A line's monthly volume: its door's, or the sum of the application's doors. */
export function monthlyVolumeOf(line: OnboardingLine): number {
  return line.door === null
    ? line.application.doors.reduce((sum, door): number => sum + door.monthlyVolume, 0)
    : line.door.monthlyVolume;
}

/** The payment terms a cell offers. */
const TERMS = WholesaleApplicationRowSchema.shape.terms.options.map((terms) => ({ value: terms, label: terms }));

/** Money as the table writes it: sen, in ringgit. */
const MONEY = new Intl.NumberFormat("en-MY", { style: "currency", currency: SHOWCASE_CURRENCY });

/** The credit limit an application may be offered: nothing below zero, and no more than it asked for. */
export function creditLimitRule(row: DataTableEditRow): GridEditRule {
  const requested = z.number().catch(0).parse(row.value("requestedCredit"));
  return {
    schema: z.number().min(0),
    validate: (value) =>
      z.number().max(requested).safeParse(value).success
        ? null
        : `Offer no more than the ${MONEY.format(requested / 100)} asked for.`,
  };
}

/** The columns. The applicant holds the tree's toggle; a door's line fills only its name and volume. */
const COLUMNS: readonly DataTableColumnDef<OnboardingLine>[] = [
  {
    id: "company",
    accessorFn: (line: OnboardingLine): string => line.door?.name ?? line.application.company,
    header: "Applicant",
    size: 250,
  },
  {
    id: "contact",
    accessorFn: own((application): string => application.contact),
    header: "Contact",
    size: 190,
    cell: analyticsCell(cellRenderer<OnboardingLine, "avatar">("avatar", {})),
  },
  {
    id: "channel",
    accessorFn: own((application): string => application.channel),
    header: "Channel",
    size: 140,
    cell: analyticsCell(cellRenderer<OnboardingLine, "badge">("badge", { variant: "outline" })),
  },
  {
    id: "queue",
    accessorFn: own((application): string => application.queue),
    header: "Queue",
    size: 170,
    cell: analyticsCell(cellRenderer<OnboardingLine, "badge">("badge", { variantFor: queueVariant })),
  },
  {
    id: "decision",
    accessorFn: own((application): string => application.decision),
    header: "Decision",
    size: 130,
    meta: { editor: cellEditor("select", { options: DECISIONS }), editable: isApplication },
    cell: analyticsCell(cellRenderer<OnboardingLine, "status">("status", { options: DECISIONS })),
  },
  {
    id: "terms",
    accessorFn: own((application): string => application.terms),
    header: "Terms",
    size: 100,
    meta: {
      description: "Payment terms: cash on delivery, or days to pay",
      editor: cellEditor("select", { options: TERMS }),
      editable: isApplication,
    },
    cell: analyticsCell(cellRenderer<OnboardingLine, "badge">("badge", { variant: "secondary" })),
  },
  {
    id: "checks",
    header: "Checks",
    columns: CHECKS.map((check): DataTableColumnDef<OnboardingLine> => ({
      id: check.id,
      accessorFn: own((application): string | null => checkAnswer(application, check.id)),
      header: check.header,
      size: 100,
      meta: { description: check.label },
      cell: analyticsCell(cellRenderer<OnboardingLine, "check">("check", {})),
    })),
  },
  {
    id: "requestedCredit",
    accessorFn: own((application): number => application.requestedCredit),
    header: "Requested",
    size: 140,
    meta: { align: "end", description: "The credit the applicant asked for" },
    cell: analyticsCell(cellRenderer<OnboardingLine, "currency">("currency", { currency: SHOWCASE_CURRENCY })),
  },
  {
    id: "creditLimit",
    accessorFn: own((application): number => application.creditLimit),
    header: "Credit limit",
    size: 140,
    meta: {
      align: "end",
      description: "The credit offered",
      editor: cellEditor("money", { currency: SHOWCASE_CURRENCY }),
      editable: isApplication,
      validateFor: creditLimitRule,
    },
    cell: analyticsCell(cellRenderer<OnboardingLine, "currency">("currency", { currency: SHOWCASE_CURRENCY })),
  },
  {
    id: "monthlyVolume",
    accessorFn: monthlyVolumeOf,
    header: "Monthly volume",
    size: 150,
    meta: { align: "end", description: "What the doors would order a month; an application's is its doors' sum" },
    cell: analyticsCell(cellRenderer<OnboardingLine, "currency">("currency", { currency: SHOWCASE_CURRENCY })),
  },
  {
    id: "riskScore",
    accessorFn: own((application): number => application.riskScore),
    header: "Risk",
    size: 150,
    meta: { description: "The risk score, 0 to 100; higher is riskier" },
    cell: analyticsCell(
      cellRenderer<OnboardingLine, "progress">("progress", {
        variant: "bar",
        toneFor: (line: OnboardingLine): CellTone => riskTone(line.application),
        format: { maximumFractionDigits: 0 },
      }),
    ),
  },
  {
    id: "submittedAt",
    accessorFn: own((application): number => application.submittedAt),
    header: "Submitted",
    size: 180,
    cell: analyticsCell(cellRenderer<OnboardingLine, "date">("date", { style: "dateTime" })),
  },
];

/** An application's answer to one check, by the check's id. */
export function checkAnswer(application: WholesaleApplicationRow, id: string): string | null {
  const { checks } = application;
  switch (id) {
    case "registration":
      return checks.registration;
    case "bankReference":
      return checks.bankReference;
    case "tradeReference":
      return checks.tradeReference;
    case "halal":
      return checks.halal;
    default:
      return null;
  }
}

/** The last decision, and the applications as they were before it, which Undo puts back. */
export interface DecisionUndo {
  readonly decision: Decision;
  readonly before: readonly WholesaleApplicationRow[];
}

/** The applications, and the last decision. */
export interface OnboardingBoard {
  readonly applications: readonly WholesaleApplicationRow[];
  readonly last: DecisionUndo | null;
}

/** What a row's menu, a bulk action or Undo does to the board. */
export type OnboardingChange =
  | { readonly kind: "decide"; readonly ids: readonly string[]; readonly decision: Decision }
  | { readonly kind: "undo" }
  | { readonly kind: "edit"; readonly edit: DataTableCellEdit };

/** The fields a cell edits, each read back through the application's schema. */
const EditableFieldsSchema = WholesaleApplicationRowSchema.pick({ decision: true, terms: true, creditLimit: true }).partial();

/** An application with the field an edit names set, when the edit is of it and the value fits the field. */
export function editedApplication(application: WholesaleApplicationRow, edit: DataTableCellEdit): WholesaleApplicationRow {
  if (edit.rowId !== application.id) return application;
  const fields = EditableFieldsSchema.safeParse(Object.fromEntries([[edit.columnId, edit.value]]));
  return fields.success ? { ...application, ...fields.data } : application;
}

/** The board after one change. A decision on no application changes nothing. */
export function onboardingBoardAfter(board: OnboardingBoard, change: OnboardingChange): OnboardingBoard {
  const { applications, last } = board;
  if (change.kind === "edit") {
    return { ...board, applications: applications.map((application) => editedApplication(application, change.edit)) };
  }
  if (change.kind === "undo") {
    if (last === null) return board;
    return {
      last: null,
      applications: applications.map(
        (application): WholesaleApplicationRow =>
          last.before.find((before): boolean => before.id === application.id) ?? application,
      ),
    };
  }
  const ids = new Set(change.ids);
  const before = applications.filter((application): boolean => ids.has(application.id));
  if (before.length === 0) return board;
  return {
    last: { decision: change.decision, before },
    applications: applications.map((application): WholesaleApplicationRow =>
      ids.has(application.id) ? { ...application, decision: change.decision } : application,
    ),
  };
}

/** The decision an action names; anything else holds. */
export function decisionOf(actionId: string): Decision {
  if (actionId === "approve") return "approved";
  return actionId === "decline" ? "declined" : "hold";
}

/**
 * The applications a bulk target names. Every application is on the one page, so the table names them one by one;
 * "every matching row" would be every application but the ones left out.
 */
export function targetIds(target: GridRecordTarget, applications: readonly WholesaleApplicationRow[]): readonly string[] {
  if (target.kind === "rows") return target.rowIds;
  const excluded = new Set(target.excludedRowIds);
  return applications.flatMap((application): string[] => (excluded.has(application.id) ? [] : [application.id]));
}

/** What the notice above the table says of the last decision. */
export function decisionMessage(last: DecisionUndo): string {
  const [only, ...others] = last.before;
  const what = only !== undefined && others.length === 0 ? only.company : `${String(last.before.length)} applications`;
  return `${what}: ${decisionWord(last.decision)}.`;
}

/** A decision in the notice's words. */
export function decisionWord(decision: Decision): string {
  switch (decision) {
    case "pending":
      return "back to pending";
    case "approved":
      return "approved";
    case "hold":
      return "on hold";
    case "declined":
      return "declined";
  }
}

/** The first state: the stored applications, with nothing to undo. */
export function firstBoard(rows: readonly WholesaleApplicationRow[]): OnboardingBoard {
  return { applications: rows, last: null };
}

/** Whether a row is an application's own line, not a door's. */
function isApplication(row: { readonly depth: number }): boolean {
  return row.depth === 0;
}

/** A row's decision, read from its cell. */
function decisionAt(row: { readonly getValue: <TValue>(columnId: string) => TValue }): string | null {
  return row.getValue<string | null>("decision");
}

/** The row actions, on an application's line only: approve, hold or decline, whichever it is not already. */
const ACTIONS: readonly RowAction[] = [
  { id: "approve", label: "Approve", visible: (row): boolean => isApplication(row) && decisionAt(row) !== "approved" },
  { id: "hold", label: "Put on hold", visible: (row): boolean => isApplication(row) && decisionAt(row) !== "hold" },
  {
    id: "decline",
    label: "Decline",
    destructive: true,
    visible: (row): boolean => isApplication(row) && decisionAt(row) !== "declined",
  },
];

/** A line's name: the applicant, or the door. */
const lineName: GridRowLabel = (row): string => row.getValue<string>("company");

/**
 * The queue tiles and the credit asked for, over the applications' own lines: each queue's tile counts the
 * applications in it, and the credit tile rolls up as the API's figure says.
 */
export function queueTiles(figures: readonly ShowcaseKpi[], lines: readonly OnboardingRecord[]): readonly ShowcaseKpi[] {
  const applications = lines.flatMap((line) => (line.door === null ? [line.application] : []));
  return kpisOverRows(figures, applications).map((kpi: ShowcaseKpi): ShowcaseKpi => {
    const queue = WholesaleQueueSchema.safeParse(kpi.id);
    if (!queue.success) return kpi;
    const current = applications.filter((application): boolean => application.queue === queue.data).length;
    return { ...kpi, value: { ...kpi.value, current } };
  });
}

/** A label and its value, in a sheet's list. */
function Figure({ label, children }: { readonly label: string; readonly children: React.ReactNode }): React.JSX.Element {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </>
  );
}

/** An application's four tabs: the application, its doors, its checks and its history. */
function ApplicationSheet({ line }: { readonly line: OnboardingRecord }): React.JSX.Element {
  const { application, door } = line;
  const money = { currency: SHOWCASE_CURRENCY };
  return (
    <div className="flex flex-col gap-4">
      {door === null ? null : (
        <p className="text-sm text-muted-foreground">
          {door.name}, in {door.state}, is one of the doors {application.company} would supply.
        </p>
      )}
      <Tabs defaultValue="application" className="gap-4">
        <TabsList>
          <TabsTrigger value="application">Application</TabsTrigger>
          <TabsTrigger value="doors">Doors</TabsTrigger>
          <TabsTrigger value="checks">Checks</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>
        <TabsContent value="application">
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <Figure label="Contact">{application.contact}</Figure>
            <Figure label="Channel">{application.channel}</Figure>
            <Figure label="Decision">
              <StatusCell row={application} value={application.decision} config={{ options: DECISIONS }} />
            </Figure>
            <Figure label="Terms">{application.terms}</Figure>
            <Figure label="Requested">
              <CurrencyCell row={application} value={application.requestedCredit} config={money} />
            </Figure>
            <Figure label="Credit limit">
              <CurrencyCell row={application} value={application.creditLimit} config={money} />
            </Figure>
            <Figure label="Risk">
              <ProgressCell row={application} value={application.riskScore} config={{ toneFor: riskTone }} />
            </Figure>
          </dl>
        </TabsContent>
        <TabsContent value="doors">
          <ul className="flex flex-col gap-2 text-sm" aria-label={`Doors ${application.company} would supply`}>
            {application.doors.map((outlet): React.JSX.Element => (
              <li key={outlet.id} className="flex items-center justify-between gap-2">
                <span>
                  {outlet.name} <span className="text-muted-foreground">· {outlet.state}</span>
                </span>
                <CurrencyCell row={outlet} value={outlet.monthlyVolume} config={money} />
              </li>
            ))}
          </ul>
        </TabsContent>
        <TabsContent value="checks">
          <dl className="grid grid-cols-2 gap-2 text-sm">
            {CHECKS.map((check): React.JSX.Element => (
              <Figure key={check.id} label={check.label}>
                <CheckCell row={application} value={checkAnswer(application, check.id)} config={{ showLabel: true }} />
              </Figure>
            ))}
          </dl>
        </TabsContent>
        <TabsContent value="history">
          <ol className="flex flex-col gap-2 text-sm">
            {application.history.map((event): React.JSX.Element => (
              <li key={`${String(event.at)}-${event.event}`} className="flex items-center justify-between gap-2">
                <span>{event.event}</span>
                <DateCell row={application} value={event.at} config={{ style: "dateTime" }} />
              </li>
            ))}
          </ol>
        </TabsContent>
      </Tabs>
    </div>
  );
}

/** The features, built once: the table reads its list on the first render. */
function onboardingFeatures(
  applications: readonly WholesaleApplicationRow[],
  figures: readonly ShowcaseKpi[],
  dispatch: (change: OnboardingChange) => void,
  exportSink: ExampleExportProps["exportSink"],
): readonly DataTableFeature[] {
  const rowPort = localCommandPort<GridRowActionCommand>((command: GridRowActionCommand): void =>
    dispatch({ kind: "decide", ids: [command.rowId], decision: decisionOf(command.actionId) }),
  );
  const bulkPort = localCommandPort<GridBulkActionCommand>((command: GridBulkActionCommand): void =>
    dispatch({ kind: "decide", ids: targetIds(command.target, applications), decision: decisionOf(command.actionId) }),
  );
  return [
    scenarioKpiBand({
      label: "Applications by queue",
      schema: OnboardingLineSchema,
      kpis: (lines: readonly OnboardingRecord[]): readonly ShowcaseKpi[] => queueTiles(figures, lines),
    }),
    ...reviewQueuePreset({
      filtering: {},
      pagination: false,
      expanding: { rowLabel: lineName },
      rowSelection: { enableRow: isApplication, rowLabel: lineName },
      bulkActions: {
        port: bulkPort,
        actions: [
          { id: "approve", label: "Approve" },
          { id: "hold", label: "Put on hold" },
        ],
      },
      rowActions: { actions: ACTIONS, port: rowPort, rowLabel: lineName },
      sideSheet: {
        title: lineName,
        rowLabel: lineName,
        render: (row): React.ReactNode =>
          withRecord(OnboardingLineSchema, row, (line): React.ReactNode => <ApplicationSheet line={line} />),
      },
    }),
    filterBuilder({
      columns: {
        queue: { kind: "enum", options: QUEUES },
        decision: { kind: "enum", options: DECISIONS.map(({ value, label }) => ({ value, label })) },
        channel: { kind: "text" },
      },
    }),
    quickFilters({ presets: choicePresets("queue", QUEUES), labels: { presets: "Queue" } }),
    // The decision and terms pick from their cells and the credit limit is typed in, on an application's line only;
    // the toolbar's Undo edit and Redo edit step through them, and the notice's Undo takes back a menu's decision.
    editing({
      onCellEdit: (edit: DataTableCellEdit): void => dispatch({ kind: "edit", edit }),
      rowLabel: lineName,
      labels: { undo: "Undo edit", redo: "Redo edit" },
    }),
    exportingTo(exportSink, { title: "Wholesale applications", formats: ["csv"] }),
  ];
}

/** The applicant pinned at the start, and the newest application first. */
const INITIAL_STATE: Partial<GridState> = {
  columnPinning: { start: ["company"], end: [] },
  sorting: [{ id: "submittedAt", desc: true }],
};

/**
 * Scenario 5. The queue tiles count the applications the search leaves; a queue's preset shows only its applications.
 * Open an application for its doors; tick several to approve or hold them together, or use a row's menu; Undo reverts
 * the last decision. The button at the end of a row opens the application, its doors, checks and history in a side
 * sheet; Export writes the queue shown as CSV.
 */
export function DataTableScenario05Example({ exportSink }: ExampleExportProps = {}): React.JSX.Element {
  // analytics: wired by the analytics track. The the queue tiles, the door lines and decisions (kept in the browser) still run in the browser, over every row, until the
  // analytics track gives this table a server port.
  const stored = useShowcaseDatasetRowsForAnalytics(WHOLESALE_DATASET, WholesaleApplicationRowSchema);
  const kpis = showcaseKpisOf(useShowcaseDatasetMeta(WHOLESALE_DATASET).kpis);
  const [board, dispatch] = React.useReducer(onboardingBoardAfter, stored, firstBoard);
  const [features] = React.useState((): readonly DataTableFeature[] => onboardingFeatures(stored, kpis, dispatch, exportSink));
  const lines = board.applications.map(lineOf);
  const { last } = board;

  return (
    <div className="flex w-full flex-col gap-3">
      {last === null ? null : (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 py-2 text-sm"
          data-slot="scenario-undo"
        >
          <span>{decisionMessage(last)}</span>
          <Button variant="link" size="sm" onClick={(): void => dispatch({ kind: "undo" })}>
            Undo
          </Button>
        </div>
      )}
      <DataTable
        data={lines}
        columns={COLUMNS}
        getRowId={(line: OnboardingLine): string => line.id}
        getSubRows={(line: OnboardingLine): readonly OnboardingLine[] => line.doors}
        aria-label="Wholesale applications"
        features={features}
        initialState={INITIAL_STATE}
      />
    </div>
  );
}
