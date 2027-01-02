// ReUI Advanced scenario 14, Strategy Scorecard (PRESETS.md §14): a balanced scorecard as a three-level tree, four
// perspectives over nine objectives over thirty KPIs. Each node shows its weight in its parent, its 0–100 score against
// the target of 75 (a parent's is the weighted average of its children's), its status, this month's change and a year
// of scores as a dot matrix. A KPI's score edits in its cell, and every node above it and the overall score follow; its menu
// changes how it is scored, with Undo; the side sheet opens a node with its
// children and checks that their weights add up to 100 %. The Export menu writes the open rows as an Excel workbook,
// each objective and KPI an outline level under its parent.
//
// The plain table path: the API serves the tree one level at a time (#51, D3). A KPI's score edits in its cell; the API
// scores every node above it again on the change (weighted, like aggregation's weightedAverage: a domain rule on
// write), and the band of key figures, the overall score among them, is the API's over every node, open or not.

import { type StrategyScorecardRow, StrategyScorecardRowSchema } from "@repo/contracts/showcase";
import type { GridCellEditCommand } from "@repo/ui-kit-logic";
import { Button } from "@repo/ui/components/button";
import {
  analyticsCell,
  columnPinning,
  columnVisibility,
  DataTable,
  editing,
  expanding,
  keyboardNavigation,
  rowActions,
  sideSheet,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridCommandBase,
  type GridCommandPort,
  type GridRowActionCommand,
  type GridRowLabel,
  type GridState,
  type RowAction,
} from "@repo/ui/components/data-table";
import {
  cellEditor,
  cellRenderer,
  ProgressCell,
  type StatusCellOption,
} from "@repo/ui/components/data-table-cells/data-table-cells";
import * as React from "react";
import { z } from "zod";

import {
  figureKey,
  type ShowcaseDatasetFigure,
  type ShowcaseGroupFigures,
  type ShowcaseRowWrite,
  useShowcaseDatasetGroupFigures,
  useShowcaseDatasetLevel,
  useShowcaseDatasetMeta,
  useShowcaseDatasetSource,
  useShowcaseRowCommands,
} from "@/features/showcase/application/showcase-dataset-source";
import { type ShowcaseKpi, showcaseKpisOf } from "@/features/showcase/utils/showcase-presentation";

import { exportingTo, recordOf, ScenarioKpiBand, withRecord, type ExampleExportProps } from "./data-table-scenario-parts";

/** The score every node aims for. */
export const SCORE_TARGET = 75;

/** A KPI's score as it may be entered: 0 to 100. */
const KpiScoreSchema = z.number().min(0).max(100);

/** How a KPI can be scored. */
type Scoring = NonNullable<StrategyScorecardRow["scoring"]>;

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
const COLUMNS: readonly DataTableColumnDef<StrategyScorecardRow>[] = [
  { accessorKey: "name", header: "Perspective, objective or KPI", size: 280 },
  {
    accessorKey: "owner",
    header: "Owner",
    size: 180,
    cell: analyticsCell(cellRenderer<StrategyScorecardRow, "avatar">("avatar", {})),
  },
  {
    accessorKey: "weight",
    header: "Weight",
    size: 90,
    meta: { align: "end", description: "The node's share of its parent" },
    // TODO(#51 engine): editing() with validation() and history() — the weight is editable, the weights under one
    // parent must total 100 %, and Cmd/Ctrl+Z undoes an edit.
    cell: analyticsCell(cellRenderer<StrategyScorecardRow, "percentage">("percentage", { format: { maximumFractionDigits: 0 } })),
  },
  {
    accessorKey: "score",
    header: "Score",
    size: 170,
    // A KPI's score is entered; every node above it is scored from its children by the API, on every change.
    meta: {
      description: `0 to 100, against a target of ${String(SCORE_TARGET)}`,
      editor: cellEditor("number", {}),
      editable: (row): boolean => recordOf(StrategyScorecardRowSchema, row)?.kind === "kpi",
      validate: { schema: KpiScoreSchema },
    },
    cell: analyticsCell(
      cellRenderer<StrategyScorecardRow, "progress">("progress", {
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
    cell: analyticsCell(cellRenderer<StrategyScorecardRow, "status">("status", { options: STATUSES })),
  },
  {
    accessorKey: "monthlyChange",
    header: "Change this month",
    size: 150,
    meta: { description: "Points gained or lost since last month" },
    cell: analyticsCell(
      cellRenderer<StrategyScorecardRow, "bar">("bar", {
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
    accessorFn: (node: StrategyScorecardRow): number => latestOf(node.history),
    header: "12 months",
    size: 110,
    cell: analyticsCell(
      cellRenderer<StrategyScorecardRow, "sparkline">("sparkline", {
        variant: "dot-matrix",
        points: (node: StrategyScorecardRow): readonly number[] => node.history,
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
      cellRenderer<StrategyScorecardRow, "badge">("badge", {
        variant: "outline",
        labelFor: (node: StrategyScorecardRow): string => scoringLabel(node.scoring),
      }),
    ),
  },
  {
    accessorKey: "offTrackKpis",
    header: "Off track",
    size: 100,
    meta: { align: "end", description: "KPIs off track at or under this node" },
    cell: analyticsCell(cellRenderer<StrategyScorecardRow, "number">("number", {})),
  },
];

/** The name pinned at the start, and every perspective open on its objectives. */
const INITIAL_STATE: Partial<GridState> = {
  columnPinning: { start: ["name"], end: [] },
  expanded: { P1: true, P2: true, P3: true, P4: true },
};

/** The dataset the scenario reads: the 43 nodes of the tree, on the API. */
export const STRATEGY_DATASET = "strategy-scorecard";

/** The scoring methods a KPI's menu offers, in order. */
const SCORINGS: readonly Scoring[] = ["Linear", "Threshold", "Binary"];

/** A KPI scored another way, by its menu or Undo. */
export interface ScoreKpiCommand extends GridCommandBase<"score-kpi"> {
  readonly rowId: string;
  readonly scoring: Scoring;
}

/**
 * What the scorecard's command port carries: a KPI's score entered in its cell, or a KPI scored another way. The
 * menu's items send their own commands.
 */
export type ScorecardCommand = GridCellEditCommand | GridRowActionCommand | ScoreKpiCommand;

/**
 * The change of a KPI's score or scoring on the API, or `null` for a plain row action, an edit of another cell, or a
 * score out of 0 to 100. The API scores every node above the KPI again, by weight.
 */
export function scorecardWrites(command: ScorecardCommand): readonly ShowcaseRowWrite[] | null {
  switch (command.type) {
    case "row.action":
      return null;
    case "cell.edit": {
      const score = command.columnId === "score" ? KpiScoreSchema.safeParse(command.value) : null;
      return score?.success === true
        ? [
            {
              datasetId: STRATEGY_DATASET,
              rowId: command.rowId,
              columnId: "score",
              changes: { score: score.data },
              version: null,
            },
          ]
        : null;
    }
    case "score-kpi":
      return [{ datasetId: STRATEGY_DATASET, rowId: command.rowId, changes: { scoring: command.scoring }, version: null }];
  }
}

/** The last scoring change, for the Undo notice: the KPI, and how it was scored before. */
export interface LastScoring {
  readonly id: string;
  readonly name: string;
  readonly from: Scoring;
}

/**
 * Scores a KPI by `scoring` on the API, and tells `onScored` how it was scored before once the change took. A node that
 * is no KPI (scored from its children), or a row that holds no node, is left.
 */
export async function scoreKpi(
  port: GridCommandPort<ScorecardCommand>,
  node: StrategyScorecardRow | null,
  scoring: Scoring,
  onScored: (last: LastScoring) => void,
): Promise<void> {
  const from = node?.scoring ?? null;
  if (node === null || from === null) return;
  const result = await port.execute({ type: "score-kpi", commandId: crypto.randomUUID(), rowId: node.id, scoring }, {});
  if (result.kind === "applied") onScored({ id: node.id, name: node.name, from });
}

/** The menu item that scores a KPI by `scoring`, shown on KPIs scored another way. */
function scoringAction(
  scoring: Scoring,
  port: GridCommandPort<ScorecardCommand>,
  onScored: (last: LastScoring) => void,
): RowAction {
  return {
    id: scoring,
    label: `Score as ${SCORING_LABELS[scoring].toLowerCase()}`,
    visible: (row): boolean => {
      const node = recordOf(StrategyScorecardRowSchema, row);
      return node !== null && node.scoring !== null && node.scoring !== scoring;
    },
    onSelect: (row): void => {
      void scoreKpi(port, recordOf(StrategyScorecardRowSchema, row), scoring, onScored);
    },
  };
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

/** The overall score: the perspectives' scores weighted by their weights, worked out by the API. */
const OVERALL_FIGURE: ShowcaseDatasetFigure = { field: "score", aggregation: "weightedAverage", weightField: "weight" };

/**
 * The figures the API works out by kind of node: the off-track KPIs summed, and the overall score, over the
 * perspectives.
 */
const KIND_FIGURES: readonly ShowcaseDatasetFigure[] = [{ field: "offTrackKpis", aggregation: "sum" }, OVERALL_FIGURE];

/**
 * The key figures from the API's groups by kind of node, over the rows as they are now: the overall score, the
 * off-track KPIs under the perspectives, and the count of KPIs. A KPI's new score moves every node above it on the API,
 * so the overall score follows. A figure the API adds that the scenario does not know stays as sent.
 */
export function scorecardFigures(
  figures: readonly ShowcaseKpi[],
  kinds: ReadonlyMap<string, ShowcaseGroupFigures>,
): ShowcaseKpi[] {
  const perspectives = kinds.get("perspective")?.figures;
  const current: ReadonlyMap<string, number | undefined> = new Map([
    ["overall", perspectives?.get(figureKey(OVERALL_FIGURE))],
    ["offTrack", perspectives?.get(figureKey({ field: "offTrackKpis", aggregation: "sum" }))],
    ["kpis", kinds.get("kpi")?.rowCount ?? 0],
  ]);
  return figures.map((kpi: ShowcaseKpi): ShowcaseKpi => {
    const value = current.get(kpi.id);
    return value === undefined ? kpi : { ...kpi, value: { ...kpi.value, current: value } };
  });
}

/** The band of key figures, worked out by the API over every node, open or not. */
function ScorecardBand({ kpis }: { readonly kpis: readonly ShowcaseKpi[] }): React.JSX.Element {
  const kinds = useShowcaseDatasetGroupFigures(STRATEGY_DATASET, "kind", KIND_FIGURES);
  return <ScenarioKpiBand label="Key figures of the scorecard" kpis={scorecardFigures(kpis, kinds)} />;
}

/** A node's sheet, with its children read from the API. */
function NodeSheetOver({ node }: { readonly node: StrategyScorecardRow }): React.JSX.Element {
  const parts = useShowcaseDatasetLevel(STRATEGY_DATASET, StrategyScorecardRowSchema, node.id);
  return <NodeSheet node={node} parts={parts} />;
}

/** The features, built once: the table reads its list on the first render. */
function scorecardFeatures(
  port: GridCommandPort<ScorecardCommand>,
  onScored: (last: LastScoring) => void,
  exportSink: ExampleExportProps["exportSink"],
): readonly DataTableFeature[] {
  return [
    expanding({ rowLabel }),
    // TODO(#51 engine): conditionalFormatting() on the plain path — the score tint; until then the score bar's tone and
    // the status carry it.
    columnVisibility(),
    columnPinning(),
    keyboardNavigation(),
    // A KPI's score edits in its cell (Enter or a double-click), saved on the API, which scores every node above it.
    editing({ port, rowLabel, labels: { undo: "Undo edit", redo: "Redo edit" } }),
    rowActions({ actions: SCORINGS.map((scoring) => scoringAction(scoring, port, onScored)), port, rowLabel }),
    sideSheet({
      title: rowLabel,
      rowLabel,
      render: (row): React.ReactNode =>
        withRecord(StrategyScorecardRowSchema, row, (node: StrategyScorecardRow): React.ReactNode => (
          <React.Suspense fallback={<p className="text-sm text-muted-foreground">Loading the node…</p>}>
            <NodeSheetOver node={node} />
          </React.Suspense>
        )),
    }),
    exportingTo(exportSink, { title: "Strategy scorecard", formats: ["xlsx"] }),
  ];
}

/**
 * Scenario 14. Open a perspective or an objective from the toggle in its first cell, or every node with "Expand all":
 * the API reads each level as it opens. A KPI's menu scores it another way on the API, with Undo. "Open" at a row's
 * end shows the node and its children's weights. "Export as Excel" writes the rows that are open, each level an
 * outline level of the sheet.
 */
export function DataTableScenario14Example({ exportSink }: ExampleExportProps = {}): React.JSX.Element {
  const source = useShowcaseDatasetSource(STRATEGY_DATASET, StrategyScorecardRowSchema);
  const kpis = showcaseKpisOf(useShowcaseDatasetMeta(STRATEGY_DATASET).kpis);
  const port = useShowcaseRowCommands(scorecardWrites);
  const [changed, setChanged] = React.useState<LastScoring | null>(null);
  const [features] = React.useState((): readonly DataTableFeature[] => scorecardFeatures(port, setChanged, exportSink));
  /** Scores the KPI as it was, and drops the notice. */
  const undo = (last: LastScoring): void => {
    setChanged(null);
    void port.execute({ type: "score-kpi", commandId: crypto.randomUUID(), rowId: last.id, scoring: last.from }, {});
  };

  return (
    <div className="flex w-full flex-col gap-3">
      <ScorecardBand kpis={kpis} />
      {changed === null ? null : (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 py-2 text-sm"
          data-slot="scenario-undo"
        >
          <span>{changed.name} is scored another way.</span>
          <Button variant="link" size="sm" onClick={(): void => undo(changed)}>
            Undo
          </Button>
        </div>
      )}
      <DataTable
        source={source}
        columns={COLUMNS}
        getRowId={(node: StrategyScorecardRow): string => node.id}
        aria-label="Strategy scorecard"
        features={features}
        initialState={INITIAL_STATE}
      />
    </div>
  );
}
