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
// which `quickFilters()` needs.
//
// Everything runs on the API (#51, D3): the doors are child rows of their application, read when it opens. A search
// or a filter keeps whole subtrees (`treeMatch: "subtree"`): an application that matches shows all of its doors, and
// a door that matches shows under its application with the other doors that match. Decisions and edits are changes
// of the rows on the API, Undo writing the earlier decisions back, and the queue tiles are the API's count of each
// queue's applications among those the table shows, under the same match.

import type { GridMatch, GridTreeMatch, GridTreeQuery } from "@repo/contracts";
import {
  SHOWCASE_CURRENCY,
  WholesaleApplicationRowSchema,
  type WholesaleLineRow,
  WholesaleLineRowSchema,
  WholesaleQueueSchema,
} from "@repo/contracts/showcase";
import type {
  CellTone,
  GridCellEditCommand,
  GridCommandBase,
  GridCommandPort,
  GridCommandResult,
  GridEditRule,
  GridQueryPort,
  GridRecordTarget,
} from "@repo/ui-kit-logic";
import { gridRejected } from "@repo/ui-kit-logic";
import type { BadgeVariant } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  analyticsCell,
  DataTable,
  editing,
  filterBuilder,
  quickFilters,
  reviewQueuePreset,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridBulkActionCommand,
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
  type ShowcaseDatasetFigure,
  type ShowcaseGroupFigures,
  type ShowcaseRowWrite,
  useShowcaseDatasetFigures,
  useShowcaseDatasetGroupFigures,
  useShowcaseDatasetLevel,
  useShowcaseDatasetMeta,
  useShowcaseDatasetSource,
  useShowcaseRowCommands,
} from "@/features/showcase/application/showcase-dataset-source";
import { type ShowcaseKpi, showcaseKpisOf } from "@/features/showcase/utils/showcase-presentation";

import { kpiFigures, kpisFromFigures } from "./data-table-scenario-kit-16-30";
import {
  choicePresets,
  exportingTo,
  recordOf,
  ScenarioKpiBand,
  serverKpiBand,
  withRecord,
  type ExampleExportProps,
} from "./data-table-scenario-parts";

/** The dataset the scenario reads: the 24 applications and their doors, on the API. */
export const WHOLESALE_DATASET = "wholesale-onboarding";

/** An application's decision. */
type Decision = z.output<typeof WholesaleApplicationRowSchema.shape.decision>;

/** The four checks, in the table's order, with their column headers. */
const CHECKS = [
  { id: "registration", header: "Registration", label: "Company registration" },
  { id: "bankReference", header: "Bank", label: "Bank reference" },
  { id: "tradeReference", header: "Trade", label: "Trade reference" },
  { id: "halal", header: "Halal", label: "Halal certificate" },
];

/** The decisions and their tones. */
const DECISIONS: readonly StatusCellOption[] = [
  { value: "pending", label: "Pending", tone: "info" },
  { value: "approved", label: "Approved", tone: "success" },
  { value: "hold", label: "On hold", tone: "warning" },
  { value: "declined", label: "Declined", tone: "danger" },
];

/** Each queue's badge. */
export function queueVariant(line: WholesaleLineRow): BadgeVariant {
  switch (line.queue) {
    case "New":
      return "info-light";
    case "Credit check":
      return "warning-light";
    case "Awaiting documents":
      return "focus-light";
    case "Ready":
      return "success-light";
    case null:
      return "outline";
  }
}

/** The queues, in the order an application moves through them, as the filter builder and the queue presets offer. */
const QUEUES = ["New", "Credit check", "Awaiting documents", "Ready"].map((queue) => ({ value: queue, label: queue }));

/** The tone of a risk score: low, moderate or high. */
export function riskTone(line: WholesaleLineRow): CellTone {
  const score = line.riskScore ?? 0;
  if (score >= 70) return "danger";
  return score >= 40 ? "warning" : "success";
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
const COLUMNS: readonly DataTableColumnDef<WholesaleLineRow>[] = [
  {
    id: "company",
    accessorFn: (line: WholesaleLineRow): string => line.company,
    header: "Applicant",
    size: 250,
  },
  {
    id: "contact",
    accessorFn: (line: WholesaleLineRow): string | null => line.contact,
    header: "Contact",
    size: 190,
    cell: analyticsCell(cellRenderer<WholesaleLineRow, "avatar">("avatar", {})),
  },
  {
    id: "channel",
    accessorFn: (line: WholesaleLineRow): string | null => line.channel,
    header: "Channel",
    size: 140,
    cell: analyticsCell(cellRenderer<WholesaleLineRow, "badge">("badge", { variant: "outline" })),
  },
  {
    id: "queue",
    accessorFn: (line: WholesaleLineRow): string | null => line.queue,
    header: "Queue",
    size: 170,
    cell: analyticsCell(cellRenderer<WholesaleLineRow, "badge">("badge", { variantFor: queueVariant })),
  },
  {
    id: "decision",
    accessorFn: (line: WholesaleLineRow): string | null => line.decision,
    header: "Decision",
    size: 130,
    meta: { editor: cellEditor("select", { options: DECISIONS }), editable: isApplication },
    cell: analyticsCell(cellRenderer<WholesaleLineRow, "status">("status", { options: DECISIONS })),
  },
  {
    id: "terms",
    accessorFn: (line: WholesaleLineRow): string | null => line.terms,
    header: "Terms",
    size: 100,
    meta: {
      description: "Payment terms: cash on delivery, or days to pay",
      editor: cellEditor("select", { options: TERMS }),
      editable: isApplication,
    },
    cell: analyticsCell(cellRenderer<WholesaleLineRow, "badge">("badge", { variant: "secondary" })),
  },
  {
    id: "checks",
    header: "Checks",
    columns: CHECKS.map((check): DataTableColumnDef<WholesaleLineRow> => ({
      id: check.id,
      accessorFn: (line: WholesaleLineRow): string | null => checkAnswer(line, check.id),
      header: check.header,
      size: 100,
      meta: { description: check.label },
      cell: analyticsCell(cellRenderer<WholesaleLineRow, "check">("check", {})),
    })),
  },
  {
    id: "requestedCredit",
    accessorFn: (line: WholesaleLineRow): number | null => line.requestedCredit,
    header: "Requested",
    size: 140,
    meta: { align: "end", description: "The credit the applicant asked for" },
    cell: analyticsCell(cellRenderer<WholesaleLineRow, "currency">("currency", { currency: SHOWCASE_CURRENCY })),
  },
  {
    id: "creditLimit",
    accessorFn: (line: WholesaleLineRow): number | null => line.creditLimit,
    header: "Credit limit",
    size: 140,
    meta: {
      align: "end",
      description: "The credit offered",
      editor: cellEditor("money", { currency: SHOWCASE_CURRENCY }),
      editable: isApplication,
      validateFor: creditLimitRule,
    },
    cell: analyticsCell(cellRenderer<WholesaleLineRow, "currency">("currency", { currency: SHOWCASE_CURRENCY })),
  },
  {
    id: "monthlyVolume",
    accessorFn: (line: WholesaleLineRow): number => line.monthlyVolume,
    header: "Monthly volume",
    size: 150,
    meta: { align: "end", description: "What the doors would order a month; an application's is its doors' sum" },
    cell: analyticsCell(cellRenderer<WholesaleLineRow, "currency">("currency", { currency: SHOWCASE_CURRENCY })),
  },
  {
    id: "riskScore",
    accessorFn: (line: WholesaleLineRow): number | null => line.riskScore,
    header: "Risk",
    size: 150,
    meta: { description: "The risk score, 0 to 100; higher is riskier" },
    cell: analyticsCell(
      cellRenderer<WholesaleLineRow, "progress">("progress", {
        variant: "bar",
        toneFor: riskTone,
        format: { maximumFractionDigits: 0 },
      }),
    ),
  },
  {
    id: "submittedAt",
    accessorFn: (line: WholesaleLineRow): number | null => line.submittedAt,
    header: "Submitted",
    size: 180,
    cell: analyticsCell(cellRenderer<WholesaleLineRow, "date">("date", { style: "dateTime" })),
  },
];

/** An application's answer to one check, by the check's id. */
export function checkAnswer(line: WholesaleLineRow, id: string): string | null {
  const { checks } = line;
  if (checks === null) return null;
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

/** An application's decision: a door's line has none, and reads as pending. */
export function decisionOfLine(line: WholesaleLineRow): Decision {
  return line.decision ?? "pending";
}

/** The last decision, and the applications as they were before it, which Undo puts back. */
export interface DecisionUndo {
  readonly decision: Decision;
  readonly before: readonly WholesaleLineRow[];
}

/** A decision of each application named, set by a row's menu, a bulk action or Undo. */
export interface DecideApplicationsCommand extends GridCommandBase<"decide-applications"> {
  readonly decisions: readonly { readonly id: string; readonly decision: Decision }[];
}

/** What the queue's command port carries: an edit of a cell, or decisions. */
export type OnboardingCommand = GridCellEditCommand | DecideApplicationsCommand;

/** The fields a cell edits, each read back through the application's schema. */
const EditableFieldsSchema = WholesaleApplicationRowSchema.pick({ decision: true, terms: true, creditLimit: true }).partial();

/**
 * The changes of the rows a command makes on the API: a decision of each application named, or the field a cell
 * edit sets; `null` for an edit of any other cell or of a value that does not fit its field.
 */
export function onboardingWrites(command: OnboardingCommand): readonly ShowcaseRowWrite[] | null {
  const datasetId = WHOLESALE_DATASET;
  if (command.type === "decide-applications") {
    return command.decisions.map(({ id, decision }): ShowcaseRowWrite => ({
      datasetId,
      rowId: id,
      changes: { decision },
      version: null,
    }));
  }
  const fields = EditableFieldsSchema.safeParse(Object.fromEntries([[command.columnId, command.value]]));
  if (!fields.success || Object.keys(fields.data).length === 0) return null;
  return [{ datasetId, rowId: command.rowId, columnId: command.columnId, changes: fields.data, version: null }];
}

/**
 * Sets `decision` on the applications `ids` names among `applications` on the API, and tells `onDecided` what they
 * were before once it is set. Naming none changes nothing.
 */
export async function decideApplications(
  port: GridCommandPort<OnboardingCommand>,
  applications: readonly WholesaleLineRow[],
  ids: readonly string[],
  decision: Decision,
  onDecided: (last: DecisionUndo) => void,
): Promise<GridCommandResult> {
  const named = new Set(ids);
  const before = applications.filter((application): boolean => named.has(application.id));
  const commandId = crypto.randomUUID();
  if (before.length === 0) return { kind: "applied", commandId };
  const decisions = before.map(({ id }) => ({ id, decision }));
  const result = await port.execute({ type: "decide-applications", commandId, decisions }, {});
  if (result.kind === "applied") onDecided({ decision, before });
  return result;
}

/** Writes the decisions the applications had before `last` back on the API. */
export async function undoDecision(port: GridCommandPort<OnboardingCommand>, last: DecisionUndo): Promise<GridCommandResult> {
  const decisions = last.before.map((line) => ({ id: line.id, decision: decisionOfLine(line) }));
  return port.execute({ type: "decide-applications", commandId: crypto.randomUUID(), decisions }, {});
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
export function targetIds(target: GridRecordTarget, applications: readonly WholesaleLineRow[]): readonly string[] {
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

/** Whether a row is an application's own line, not a door's. */
function isApplication(row: { readonly depth: number }): boolean {
  return row.depth === 0;
}

/** A row's decision, read from its cell. */
function decisionAt(row: { readonly getValue: <TValue>(columnId: string) => TValue }): string | null {
  return row.getValue<string | null>("decision");
}

/** The row actions' ids and labels: approve, hold or decline. */
const ACTION_LABELS = [
  { id: "approve", label: "Approve" },
  { id: "hold", label: "Put on hold" },
  { id: "decline", label: "Decline" },
];

/**
 * The row actions, on an application's line only: approve, hold or decline, whichever it is not already, each set on
 * the API with the application's earlier decision kept for Undo.
 */
function onboardingActions(
  port: GridCommandPort<OnboardingCommand>,
  onDecided: (last: DecisionUndo) => void,
): readonly RowAction[] {
  return ACTION_LABELS.map(({ id, label }): RowAction => ({
    id,
    label,
    destructive: id === "decline",
    visible: (row): boolean => isApplication(row) && decisionAt(row) !== decisionOf(id),
    onSelect: (row): void => decideRow(port, row, decisionOf(id), onDecided),
  }));
}

/** Sets `decision` on the application a grid row holds, on the API; a row that holds no line is left. */
export function decideRow<TOriginal>(
  port: GridCommandPort<OnboardingCommand>,
  row: { readonly original: TOriginal },
  decision: Decision,
  onDecided: (last: DecisionUndo) => void,
): void {
  const line = recordOf(WholesaleLineRowSchema, row);
  if (line !== null) void decideApplications(port, [line], [line.id], decision, onDecided);
}

/** A line's name: the applicant, or the door. */
const lineName: GridRowLabel = (row): string => row.getValue<string>("company");

/** The queue tiles' groups need no figure: their row counts are the tiles. */
const NO_FIGURES: readonly ShowcaseDatasetFigure[] = [];

/**
 * The queue tiles and the credit asked for: each queue's tile counts the applications in it (`queues`, the API's
 * groups of the lines by queue; a door's line has none), and the credit tile rolls up as the API's figure says.
 */
export function queueTiles(
  kpis: readonly ShowcaseKpi[],
  queues: ReadonlyMap<string, ShowcaseGroupFigures>,
  figures: ReadonlyMap<string, number>,
): readonly ShowcaseKpi[] {
  return kpisFromFigures(kpis, figures).map((kpi: ShowcaseKpi): ShowcaseKpi => {
    if (!WholesaleQueueSchema.safeParse(kpi.id).success) return kpi;
    return { ...kpi, value: { ...kpi.value, current: queues.get(kpi.id)?.rowCount ?? 0 } };
  });
}

/**
 * Which lines a search or filter keeps: an application that matches with every door, and an application with a door
 * that matches, with the doors that do.
 */
export const WHOLESALE_TREE_MATCH = "subtree" satisfies GridTreeMatch;

/** The queue tiles over every application the table shows under its search and filter, counted by the API. */
function QueueBand({ kpis, match }: { readonly kpis: readonly ShowcaseKpi[]; readonly match: GridMatch }): React.JSX.Element {
  const shown: GridMatch = { ...match, treeMatch: WHOLESALE_TREE_MATCH };
  const queues = useShowcaseDatasetGroupFigures(WHOLESALE_DATASET, "queue", NO_FIGURES, shown);
  const figures = useShowcaseDatasetFigures(WHOLESALE_DATASET, kpiFigures(kpis), shown);
  return <ScenarioKpiBand label="Applications by queue" kpis={queueTiles(kpis, queues, figures)} />;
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

/** The doors an application would supply, read from the API: the level under it. */
function Doors({ application }: { readonly application: WholesaleLineRow }): React.JSX.Element {
  const doors = useShowcaseDatasetLevel(WHOLESALE_DATASET, WholesaleLineRowSchema, application.id);
  return (
    <ul className="flex flex-col gap-2 text-sm" aria-label={`Doors ${application.company} would supply`}>
      {doors.map((outlet): React.JSX.Element => (
        <li key={outlet.id} className="flex items-center justify-between gap-2">
          <span>
            {outlet.company} <span className="text-muted-foreground">· {outlet.state}</span>
          </span>
          <CurrencyCell row={outlet} value={outlet.monthlyVolume} config={{ currency: SHOWCASE_CURRENCY }} />
        </li>
      ))}
    </ul>
  );
}

/** A line's sheet: an application's own, or a door's, which opens its application under a note of the door. */
function LineSheet({ line }: { readonly line: WholesaleLineRow }): React.JSX.Element {
  const applications = useShowcaseDatasetLevel(WHOLESALE_DATASET, WholesaleLineRowSchema, null);
  const application = applications.find(({ id }): boolean => id === line.parentId);
  if (application === undefined) return <ApplicationSheet application={line} />;
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        {line.company}, in {line.state}, is one of the doors {application.company} would supply.
      </p>
      <ApplicationSheet application={application} />
    </div>
  );
}

/** An application's four tabs: the application, its doors, its checks and its history. */
function ApplicationSheet({ application }: { readonly application: WholesaleLineRow }): React.JSX.Element {
  const money = { currency: SHOWCASE_CURRENCY };
  return (
    <div className="flex flex-col gap-4">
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
              <StatusCell row={application} value={decisionOfLine(application)} config={{ options: DECISIONS }} />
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
          <React.Suspense fallback={<p className="text-sm text-muted-foreground">Loading the doors…</p>}>
            <Doors application={application} />
          </React.Suspense>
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

/** Every application: the queue's top level, on one page. */
const APPLICATIONS_QUERY: GridTreeQuery = {
  sorting: [],
  filter: null,
  search: "",
  pagination: { kind: "offset", pageIndex: 0, pageSize: 100 },
  grouping: [],
  parentId: null,
};

/**
 * The bulk actions' port: it reads the applications from the API as they are now, to keep their decisions for Undo,
 * then sets the action's decision on those the target names. A failed read refuses the action.
 */
export function bulkDecisionPort(
  source: Pick<GridQueryPort<WholesaleLineRow>, "load">,
  port: GridCommandPort<OnboardingCommand>,
  onDecided: (last: DecisionUndo) => void,
): GridCommandPort<GridBulkActionCommand> {
  return {
    execute: async (command: GridBulkActionCommand): Promise<GridCommandResult> => {
      const read = await source.load(APPLICATIONS_QUERY, {});
      if (!read.ok) return gridRejected(command.commandId, "The applications could not be read. Try again.");
      const applications = read.value.rows;
      const ids = targetIds(command.target, applications);
      return decideApplications(port, applications, ids, decisionOf(command.actionId), onDecided);
    },
  };
}

/** What the features act through: the table's rows, the API's port, and where a decision is told. */
interface OnboardingWiring {
  readonly source: Pick<GridQueryPort<WholesaleLineRow>, "load">;
  readonly port: GridCommandPort<OnboardingCommand>;
  readonly onDecided: (last: DecisionUndo) => void;
}

/** The features, built once: the table reads its list on the first render. */
function onboardingFeatures(
  kpis: readonly ShowcaseKpi[],
  { source, port, onDecided }: OnboardingWiring,
  exportSink: ExampleExportProps["exportSink"],
): readonly DataTableFeature[] {
  const bulkPort = bulkDecisionPort(source, port, onDecided);
  return [
    serverKpiBand((match: GridMatch): React.ReactNode => <QueueBand kpis={kpis} match={match} />),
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
      rowActions: { actions: onboardingActions(port, onDecided), rowLabel: lineName },
      sideSheet: {
        title: lineName,
        rowLabel: lineName,
        render: (row): React.ReactNode =>
          withRecord(WholesaleLineRowSchema, row, (line): React.ReactNode => (
            <React.Suspense fallback={<p className="text-sm text-muted-foreground">Loading the application…</p>}>
              <LineSheet line={line} />
            </React.Suspense>
          )),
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
    // The decision and terms pick from their cells and the credit limit is typed in, on an application's line only,
    // each a change of the row on the API; the toolbar's Undo edit and Redo edit step through them, and the notice's
    // Undo takes back a menu's or a bulk action's decision.
    editing({
      port,
      rowLabel: lineName,
      labels: { undo: "Undo edit", redo: "Redo edit" },
    }),
    exportingTo(exportSink, { title: "Wholesale applications", formats: ["csv"] }),
  ];
}

/** The applicant pinned at the start, the newest application first, and every application on the one page. */
const INITIAL_STATE: Partial<GridState> = {
  columnPinning: { start: ["company"], end: [] },
  sorting: [{ id: "submittedAt", desc: true }],
  pagination: { kind: "offset", pageIndex: 0, pageSize: 100 },
};

/**
 * Scenario 5. The queue tiles count the applications the search leaves; a queue's preset shows only its applications.
 * Open an application for its doors; tick several to approve or hold them together, or use a row's menu; Undo reverts
 * the last decision. The button at the end of a row opens the application, its doors, checks and history in a side
 * sheet; Export writes the queue shown as CSV.
 */
export function DataTableScenario05Example({ exportSink }: ExampleExportProps = {}): React.JSX.Element {
  const source = useShowcaseDatasetSource(WHOLESALE_DATASET, WholesaleLineRowSchema, { treeMatch: WHOLESALE_TREE_MATCH });
  const kpis = showcaseKpisOf(useShowcaseDatasetMeta(WHOLESALE_DATASET).kpis);
  const [last, setLast] = React.useState<DecisionUndo | null>(null);
  const port = useShowcaseRowCommands(onboardingWrites);
  const [features] = React.useState((): readonly DataTableFeature[] =>
    onboardingFeatures(kpis, { source, port, onDecided: setLast }, exportSink),
  );
  /** Writes the applications' earlier decisions back on the API, and drops the notice. */
  const undo = (undone: DecisionUndo): void => {
    setLast(null);
    void undoDecision(port, undone);
  };

  return (
    <div className="flex w-full flex-col gap-3">
      {last === null ? null : (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 py-2 text-sm"
          data-slot="scenario-undo"
        >
          <span>{decisionMessage(last)}</span>
          <Button variant="link" size="sm" onClick={(): void => undo(last)}>
            Undo
          </Button>
        </div>
      )}
      <DataTable
        source={source}
        columns={COLUMNS}
        getRowId={(line: WholesaleLineRow): string => line.id}
        aria-label="Wholesale applications"
        features={features}
        initialState={INITIAL_STATE}
      />
    </div>
  );
}
