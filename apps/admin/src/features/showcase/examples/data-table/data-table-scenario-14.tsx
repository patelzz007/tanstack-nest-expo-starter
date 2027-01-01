// ReUI Advanced scenario 14, Strategy Scorecard (PRESETS.md §14): a balanced scorecard as a three-level tree, four
// perspectives over nine objectives over thirty KPIs. Each node shows its weight in its parent, its 0–100 score against
// the target of 75 (a parent's is the weighted average of its children's), its status, this month's change and a year
// of scores as a dot matrix. A KPI's menu changes how it is scored, with Undo; the side sheet opens a node with its
// children and checks that their weights add up to 100 %. The Export menu writes the open rows as an Excel workbook,
// each objective and KPI an outline level under its parent.
//
// The plain table path: the analytics view draws no tree, so the roll-up comes with the dataset (weighted, like
// aggregation's weightedAverage), and the band of key figures is drawn above the table from every node, open or not.

import { type StrategyScorecardRow, StrategyScorecardRowSchema } from "@repo/contracts/showcase";
import { Button } from "@repo/ui/components/button";
import {
  analyticsCell,
  columnPinning,
  columnVisibility,
  DataTable,
  expanding,
  keyboardNavigation,
  rowActions,
  sideSheet,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridRowActionCommand,
  type GridRowLabel,
  type GridState,
  type RowAction,
} from "@repo/ui/components/data-table";
import { cellRenderer, ProgressCell, type StatusCellOption } from "@repo/ui/components/data-table-cells/data-table-cells";
import * as React from "react";

import {
  useShowcaseDatasetMeta,
  useShowcaseDatasetRowsForAnalytics,
} from "@/features/showcase/application/showcase-dataset-source";
import { type ShowcaseKpi, showcaseKpisOf } from "@/features/showcase/utils/showcase-presentation";

import {
  exportingTo,
  localCommandPort,
  recordOf,
  ScenarioKpiBand,
  withRecord,
  type ExampleExportProps,
} from "./data-table-scenario-parts";

/** The score every node aims for. */
export const SCORE_TARGET = 75;

/** The deepest level of the tree: perspective 0, objective 1, KPI 2. */
const MAX_DEPTH = 2;

/** One node with its children, in the dataset's order. */
export interface StrategyNode extends StrategyScorecardRow {
  readonly subRows: readonly StrategyNode[];
}

/** How a KPI can be scored. */
type Scoring = NonNullable<StrategyScorecardRow["scoring"]>;

/** Each parent's children, by the parent's id, in order; the roots under "". */
export function childrenByParent(rows: readonly StrategyScorecardRow[]): ReadonlyMap<string, readonly StrategyScorecardRow[]> {
  const children = new Map<string, StrategyScorecardRow[]>();
  for (const row of rows) {
    const key = row.parentId ?? "";
    children.set(key, [...(children.get(key) ?? []), row]);
  }
  return children;
}

/**
 * The tree of `rows`, from their `parentId`s: the roots, each with its children under it. A node deeper than the
 * scorecard's three levels, or whose parent is missing, is left out.
 */
export function strategyTree(rows: readonly StrategyScorecardRow[]): readonly StrategyNode[] {
  const children = childrenByParent(rows);
  /** The nodes under `parentId`, at `depth`. */
  function nodesUnder(parentId: string, depth: number): readonly StrategyNode[] {
    if (depth > MAX_DEPTH) {
      return [];
    }
    return (children.get(parentId) ?? []).map((row): StrategyNode => ({ ...row, subRows: nodesUnder(row.id, depth + 1) }));
  }
  return nodesUnder("", 0);
}

/** The latest value of a series, oldest first; 0 for an empty one. */
export function latestOf(series: readonly number[]): number {
  return series.at(-1) ?? 0;
}

/** The total of `nodes`' weights, in whole percent. */
export function weightTotal(nodes: readonly StrategyScorecardRow[]): number {
  return nodes.reduce((sum, node): number => sum + node.weight, 0);
}

/** The statuses a score reads as: on track from 75, at risk from 55, off track below. */
const STATUSES: readonly StatusCellOption[] = [
  { value: "on-track", label: "On track", tone: "success" },
  { value: "at-risk", label: "At risk", tone: "warning" },
  { value: "off-track", label: "Off track", tone: "danger" },
];

/** The tone of a score's bar: its status's. */
function scoreTone(row: StrategyScorecardRow): "success" | "warning" | "danger" {
  if (row.status === "on-track") {
    return "success";
  }
  return row.status === "at-risk" ? "warning" : "danger";
}

/** The words for each scoring method. */
const SCORING_LABELS: Readonly<Record<Scoring, string>> = {
  Linear: "Linear",
  Threshold: "Threshold",
  Binary: "Pass or fail",
};

/** How a KPI is scored, in words; nothing for a parent, which is scored from its children. */
export function scoringLabel(scoring: Scoring | null): string {
  return scoring === null ? "" : SCORING_LABELS[scoring];
}

/** The columns: the node, its owner, weight, score, status, change, history, scoring and KPIs off track. */
const COLUMNS: readonly DataTableColumnDef<StrategyNode>[] = [
  { accessorKey: "name", header: "Perspective, objective or KPI", size: 280 },
  {
    accessorKey: "owner",
    header: "Owner",
    size: 180,
    cell: analyticsCell(cellRenderer<StrategyNode, "avatar">("avatar", {})),
  },
  {
    accessorKey: "weight",
    header: "Weight",
    size: 90,
    meta: { align: "end", description: "The node's share of its parent" },
    // TODO(#51 engine): editing() with validation() and history() — the weight is editable, the weights under one
    // parent must total 100 %, and Cmd/Ctrl+Z undoes an edit.
    cell: analyticsCell(cellRenderer<StrategyNode, "percentage">("percentage", { format: { maximumFractionDigits: 0 } })),
  },
  {
    accessorKey: "score",
    header: "Score",
    size: 170,
    meta: { description: `0 to 100, against a target of ${String(SCORE_TARGET)}` },
    cell: analyticsCell(
      cellRenderer<StrategyNode, "progress">("progress", {
        variant: "bar",
        max: 100,
        target: SCORE_TARGET,
        showValue: true,
        toneFor: scoreTone,
        format: { maximumFractionDigits: 1 },
      }),
    ),
  },
  {
    accessorKey: "status",
    header: "Status",
    size: 120,
    cell: analyticsCell(cellRenderer<StrategyNode, "status">("status", { options: STATUSES })),
  },
  {
    accessorKey: "monthlyChange",
    header: "Change this month",
    size: 150,
    meta: { description: "Points gained or lost since last month" },
    cell: analyticsCell(
      cellRenderer<StrategyNode, "bar">("bar", {
        variant: "diverging",
        min: -15,
        max: 15,
        tone: "success",
        showValue: true,
        format: { maximumFractionDigits: 1, signDisplay: "exceptZero" },
      }),
    ),
  },
  {
    id: "history",
    accessorFn: (node: StrategyNode): number => latestOf(node.history),
    header: "12 months",
    size: 110,
    cell: analyticsCell(
      cellRenderer<StrategyNode, "sparkline">("sparkline", {
        variant: "dot-matrix",
        points: (node: StrategyNode): readonly number[] => node.history,
        rows: 2,
        min: 0,
        max: 100,
        format: { maximumFractionDigits: 1 },
      }),
    ),
  },
  {
    accessorKey: "scoring",
    header: "Scoring",
    size: 130,
    cell: analyticsCell(
      cellRenderer<StrategyNode, "badge">("badge", {
        variant: "outline",
        labelFor: (node: StrategyNode): string => scoringLabel(node.scoring),
      }),
    ),
  },
  {
    accessorKey: "offTrackKpis",
    header: "Off track",
    size: 100,
    meta: { align: "end", description: "KPIs off track at or under this node" },
    cell: analyticsCell(cellRenderer<StrategyNode, "number">("number", {})),
  },
];

/** The name pinned at the start, and every perspective open on its objectives. */
const INITIAL_STATE: Partial<GridState> = {
  columnPinning: { start: ["name"], end: [] },
  expanded: { P1: true, P2: true, P3: true, P4: true },
};

/** The scorecard, and the last scoring change (so Undo can put it back). */
export interface ScorecardBoard {
  readonly rows: readonly StrategyScorecardRow[];
  readonly changed: { readonly id: string; readonly name: string; readonly from: Scoring } | null;
}

/** What a KPI's menu, or Undo, does to the board. */
export type ScorecardChange =
  | { readonly kind: "score"; readonly id: string; readonly scoring: Scoring }
  | { readonly kind: "undo" };

/** `rows` with the KPI `id` scored by `scoring`; a node that is not a KPI keeps having none. */
function rescored(rows: readonly StrategyScorecardRow[], id: string, scoring: Scoring): readonly StrategyScorecardRow[] {
  return rows.map((row): StrategyScorecardRow => (row.id === id && row.kind === "kpi" ? { ...row, scoring } : row));
}

/** The board after one change. */
export function scorecardBoardAfter(board: ScorecardBoard, change: ScorecardChange): ScorecardBoard {
  if (change.kind === "undo") {
    const { changed } = board;
    return changed === null ? board : { rows: rescored(board.rows, changed.id, changed.from), changed: null };
  }
  const row = board.rows.find((candidate): boolean => candidate.id === change.id);
  if (row === undefined || row.scoring === null || row.scoring === change.scoring) {
    return board;
  }
  return {
    rows: rescored(board.rows, change.id, change.scoring),
    changed: { id: row.id, name: row.name, from: row.scoring },
  };
}

/** The dataset the scenario reads: the 43 nodes of the tree, on the API. */
export const STRATEGY_DATASET = "strategy-scorecard";

/** The first state: the stored tree, with nothing to undo. */
export function firstBoard(rows: readonly StrategyScorecardRow[]): ScorecardBoard {
  return { rows, changed: null };
}

/** The scoring methods a KPI's menu offers, in order. */
const SCORINGS: readonly Scoring[] = ["Linear", "Threshold", "Binary"];

/** The menu item that scores a KPI by `scoring`, shown on KPIs scored another way. */
function scoringAction(scoring: Scoring): RowAction {
  return {
    id: scoring,
    label: `Score as ${SCORING_LABELS[scoring].toLowerCase()}`,
    visible: (row): boolean => {
      const node = recordOf(StrategyScorecardRowSchema, row);
      return node !== null && node.scoring !== null && node.scoring !== scoring;
    },
  };
}

/** The change a row action's command makes: its id is the scoring method. */
export function scorecardChangeOf(command: GridRowActionCommand): ScorecardChange {
  const scoring = SCORINGS.find((candidate): boolean => candidate === command.actionId) ?? "Linear";
  return { kind: "score", id: command.rowId, scoring };
}

/** Whether the weights under a node total 100 %, as the sheet says it; a shortfall or excess stands out. */
export function WeightNote({ total }: { readonly total: number }): React.JSX.Element {
  return total === 100 ? (
    <p role="note" className="text-muted-foreground">
      Weights total 100 %.
    </p>
  ) : (
    <p role="note" className="font-medium text-destructive">
      {`Weights total ${String(total)} %, not 100 %.`}
    </p>
  );
}

/** A node in the side sheet: its figures, then its children with their weights, or how it is scored. */
function NodeSheet({
  node,
  parts,
}: {
  readonly node: StrategyScorecardRow;
  readonly parts: readonly StrategyScorecardRow[];
}): React.JSX.Element {
  const total = weightTotal(parts);
  return (
    <div className="flex flex-col gap-4 text-sm">
      <dl className="grid grid-cols-2 gap-2 rounded-lg border p-4">
        <dt className="text-muted-foreground">Owner</dt>
        <dd>{node.owner}</dd>
        <dt className="text-muted-foreground">Weight in its parent</dt>
        <dd>{node.weight} %</dd>
        <dt className="text-muted-foreground">Score</dt>
        <dd>
          <ProgressCell
            row={node}
            value={node.score}
            config={{ max: 100, target: SCORE_TARGET, showValue: true, toneFor: scoreTone }}
          />
        </dd>
        <dt className="text-muted-foreground">Change this month</dt>
        <dd>
          {node.monthlyChange > 0 ? "+" : ""}
          {node.monthlyChange} points
        </dd>
        {node.scoring === null ? null : (
          <>
            <dt className="text-muted-foreground">Scoring</dt>
            <dd>{scoringLabel(node.scoring)}</dd>
          </>
        )}
      </dl>
      {parts.length === 0 ? null : (
        <section aria-label="Children and weights" className="flex flex-col gap-2 rounded-lg border p-4">
          <h3 className="font-medium">
            {node.kind === "perspective" ? "Objectives" : "KPIs"}, weighted into the score of {node.score}
          </h3>
          <ul className="flex flex-col gap-1">
            {parts.map((child): React.JSX.Element => (
              <li key={child.id} className="flex justify-between gap-2">
                <span>{child.name}</span>
                <span className="text-muted-foreground tabular-nums">
                  {child.weight} % × {child.score}
                </span>
              </li>
            ))}
          </ul>
          <WeightNote total={total} />
        </section>
      )}
    </div>
  );
}

/** A node's name, in its toggle's, menu's and sheet's names. */
const rowLabel: GridRowLabel = (row): string => row.getValue<string>("name");

/**
 * The key figures over `rows`, as a scoring change leaves them: the weighted overall score of the perspectives, the
 * off-track KPIs under them and the count of KPIs. A figure the API adds that the scenario does not know stays as sent.
 */
export function scorecardFigures(figures: readonly ShowcaseKpi[], rows: readonly StrategyScorecardRow[]): ShowcaseKpi[] {
  const perspectives = rows.filter((row: StrategyScorecardRow): boolean => row.kind === "perspective");
  const current: ReadonlyMap<string, number> = new Map([
    ["overall", Math.round(perspectives.reduce((sum, row): number => sum + row.weight * row.score, 0) / 10) / 10],
    ["offTrack", perspectives.reduce((sum, row): number => sum + row.offTrackKpis, 0)],
    ["kpis", rows.filter((row: StrategyScorecardRow): boolean => row.kind === "kpi").length],
  ]);
  return figures.map((kpi: ShowcaseKpi): ShowcaseKpi => {
    const value = current.get(kpi.id);
    return value === undefined ? kpi : { ...kpi, value: { ...kpi.value, current: value } };
  });
}

/** The features, built once: the table reads its list on the first render. */
function scorecardFeatures(
  children: ReadonlyMap<string, readonly StrategyScorecardRow[]>,
  dispatch: (change: ScorecardChange) => void,
  exportSink: ExampleExportProps["exportSink"],
): readonly DataTableFeature[] {
  const port = localCommandPort<GridRowActionCommand>((command: GridRowActionCommand): void =>
    dispatch(scorecardChangeOf(command)),
  );
  return [
    expanding({ rowLabel }),
    // TODO(#51 engine): conditionalFormatting() on the plain path — the score tint; until then the score bar's tone and
    // the status carry it.
    columnVisibility(),
    columnPinning(),
    keyboardNavigation(),
    rowActions({ actions: SCORINGS.map(scoringAction), port, rowLabel }),
    sideSheet({
      title: rowLabel,
      rowLabel,
      render: (row): React.ReactNode =>
        withRecord(StrategyScorecardRowSchema, row, (node: StrategyScorecardRow): React.ReactNode => (
          <NodeSheet node={node} parts={children.get(node.id) ?? []} />
        )),
    }),
    exportingTo(exportSink, { title: "Strategy scorecard", formats: ["xlsx"] }),
  ];
}

/**
 * Scenario 14. Open a perspective or an objective from the toggle in its first cell, or every node with "Expand all".
 * A KPI's menu scores it another way, with Undo. "Open" at a row's end shows the node and its children's weights.
 * "Export as Excel" writes the rows that are open, each level an outline level of the sheet.
 */
export function DataTableScenario14Example({ exportSink }: ExampleExportProps = {}): React.JSX.Element {
  // analytics: wired by the analytics track. The the tree, its weighted roll-up and the key figures still run in the browser, over every row, until the
  // analytics track gives this table a server port.
  const stored = useShowcaseDatasetRowsForAnalytics(STRATEGY_DATASET, StrategyScorecardRowSchema);
  const kpis = showcaseKpisOf(useShowcaseDatasetMeta(STRATEGY_DATASET).kpis);
  const [board, dispatch] = React.useReducer(scorecardBoardAfter, stored, firstBoard);
  const [features] = React.useState((): readonly DataTableFeature[] =>
    scorecardFeatures(childrenByParent(stored), dispatch, exportSink),
  );
  const tree = React.useMemo((): readonly StrategyNode[] => strategyTree(board.rows), [board.rows]);
  const { changed } = board;

  return (
    <div className="flex w-full flex-col gap-3">
      <ScenarioKpiBand label="Key figures of the scorecard" kpis={scorecardFigures(kpis, board.rows)} />
      {changed === null ? null : (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 py-2 text-sm"
          data-slot="scenario-undo"
        >
          <span>{changed.name} is scored another way.</span>
          <Button variant="link" size="sm" onClick={(): void => dispatch({ kind: "undo" })}>
            Undo
          </Button>
        </div>
      )}
      <DataTable
        data={tree}
        columns={COLUMNS}
        getRowId={(node: StrategyNode): string => node.id}
        getSubRows={(node: StrategyNode): readonly StrategyNode[] => node.subRows}
        aria-label="Strategy scorecard"
        features={features}
        initialState={INITIAL_STATE}
      />
    </div>
  );
}
