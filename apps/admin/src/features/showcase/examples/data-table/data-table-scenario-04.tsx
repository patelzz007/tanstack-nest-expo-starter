// ReUI Advanced scenario 4, SLO Reliability Index (PRESETS.md §4): 18 service-level objectives with a 90-day trend of
// the measured level, the error budget left as a gauge, and a band of counts by state. Two controls above the table
// set one objective or one window for every SLO and recompute the level, the budget and the state from the daily
// levels. Each SLO's own objective and window also edit in their cells (Enter or a double-click), with the table's Undo
// and Redo. Exhausted, At risk and Healthy over the table show one state at a time. A row's menu mutes, unmutes or
// deletes an SLO, with Undo; a row's detail panel shows its trend in full.
//
// The plain path: the scenario is a list of records with row menus and detail panels, which only the plain table
// has; nothing is grouped or totalled, and the band counts the rows the search and the state leave. The states are
// quick-filter presets over the filter builder's tree, which `quickFilters()` needs; the builder also offers the
// service and the window.

import { SLO_TREND_DAYS, type SloRow, SloRowSchema, SloStateSchema } from "@repo/contracts/showcase";
import type { CellTone } from "@repo/ui-kit-logic";
import { Button } from "@repo/ui/components/button";
import {
  analyticsCell,
  columnPinning,
  columnVisibility,
  DataTable,
  type DataTableCellEdit,
  detailPanel,
  editing,
  filterBuilder,
  filtering,
  globalSearch,
  keyboardNavigation,
  quickFilters,
  rowActions,
  sorting,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridRowActionCommand,
  type GridRowLabel,
  type GridState,
  type RowAction,
} from "@repo/ui/components/data-table";
import {
  cellEditor,
  cellRenderer,
  PercentageCell,
  ProgressCell,
  SparklineCell,
  type StatusCellOption,
} from "@repo/ui/components/data-table-cells/data-table-cells";
import { ToggleGroup, ToggleGroupItem } from "@repo/ui/components/toggle-group";
import * as React from "react";
import { z } from "zod";

import {
  useShowcaseDatasetMeta,
  useShowcaseDatasetRowsForAnalytics,
} from "@/features/showcase/application/showcase-dataset-source";
import { type ShowcaseKpi, showcaseKpisOf } from "@/features/showcase/utils/showcase-presentation";

import { kpisOverRows } from "./data-table-scenario-kit-16-30";
import { choicePresets, localCommandPort, scenarioKpiBand, withRecord } from "./data-table-scenario-parts";

/** The dataset the scenario reads: the 18 SLOs, on the API. */
export const SLO_DATASET = "slo-reliability-index";

/** An SLO's state. */
type SloState = SloRow["state"];

/** An SLO's window. */
type SloWindow = SloRow["window"];

/** The states and their tones. */
const STATES: readonly StatusCellOption[] = [
  { value: "exhausted", label: "Exhausted", tone: "danger" },
  { value: "at-risk", label: "At risk", tone: "warning" },
  { value: "healthy", label: "Healthy", tone: "success" },
];

/** The states as the filter builder and the state presets offer them. */
const STATE_OPTIONS = STATES.map(({ value, label }) => ({ value, label }));

/** The budget left below which an SLO is at risk, in percent of its budget. */
const AT_RISK_BELOW = 25;

/** The tone of an SLO's trend and gauge: its state's. */
export function stateTone(slo: SloRow): CellTone {
  switch (slo.state) {
    case "exhausted":
      return "danger";
    case "at-risk":
      return "warning";
    case "healthy":
      return "success";
  }
}

/** The days a window covers. */
export function windowDays(window: SloWindow): number {
  switch (window) {
    case "7d":
      return 7;
    case "28d":
      return 28;
    case "30d":
      return 30;
    case "90d":
      return SLO_TREND_DAYS;
  }
}

/** The objective and the window set for every SLO, or `null` to keep each SLO's own. */
export interface SloOverride {
  readonly objective: number | null;
  readonly window: SloWindow | null;
}

/** The state an SLO is in with `budgetLeft` percent of its budget left. */
export function stateOf(budgetLeft: number): SloState {
  if (budgetLeft <= 0) return "exhausted";
  return budgetLeft < AT_RISK_BELOW ? "at-risk" : "healthy";
}

/**
 * An SLO under the override: the level is the mean of the window's last daily levels, and the budget left is what the
 * level's errors leave of the objective's budget, from 0 to 100 %. With no override the SLO is as measured.
 */
export function overridden(slo: SloRow, override: SloOverride): SloRow {
  if (override.objective === null && override.window === null) return slo;
  const objective = override.objective ?? slo.objective;
  const window = override.window ?? slo.window;
  const days = slo.dailyLevels.slice(-windowDays(window));
  const level = Math.round((days.reduce((sum, day) => sum + day, 0) / Math.max(1, days.length)) * 1000) / 1000;
  const budget = 100 - objective;
  const spent = budget <= 0 ? 1 : (100 - level) / budget;
  const budgetLeft = Math.round(Math.min(100, Math.max(0, (1 - spent) * 100)) * 10) / 10;
  return { ...slo, objective, window, level, budgetLeft, state: stateOf(budgetLeft) };
}

/** The objective an SLO may be set to, in percent: at least 90, and short of 100 (a 100 % SLO has no budget). */
const ObjectiveSchema = z.number().min(90).lt(100);

/**
 * The columns. The trend sorts by the measured level. The objective and the window edit in their cells, one SLO at a
 * time, unless the control above the table sets them for every SLO (`locked`), when the cell shows the override.
 */
export function sloColumns(locked: {
  readonly objective: boolean;
  readonly window: boolean;
}): readonly DataTableColumnDef<SloRow>[] {
  return [
    { accessorKey: "name", header: "SLO", size: 280 },
    {
      accessorKey: "service",
      header: "Service",
      size: 130,
      cell: analyticsCell(cellRenderer<SloRow, "badge">("badge", { variant: "outline" })),
    },
    { accessorKey: "owner", header: "Owner", size: 190, cell: analyticsCell(cellRenderer<SloRow, "avatar">("avatar", {})) },
    {
      accessorKey: "objective",
      header: "Objective",
      size: 136,
      meta: {
        align: "end",
        description: "The share of good events the SLO promises",
        editor: cellEditor("percent", { input: "percent" }),
        editable: !locked.objective,
        validate: { schema: ObjectiveSchema },
      },
      cell: analyticsCell(
        cellRenderer<SloRow, "percentage">("percentage", { format: { input: "percent", maximumFractionDigits: 2 } }),
      ),
    },
    {
      accessorKey: "window",
      header: "Window",
      size: 124,
      meta: {
        description: "The rolling window the level is measured over",
        editor: cellEditor("select", { options: WINDOW_OPTIONS }),
        editable: !locked.window,
      },
      cell: analyticsCell(cellRenderer<SloRow, "badge">("badge", { variant: "secondary" })),
    },
    {
      accessorKey: "level",
      header: "Measured",
      size: 140,
      meta: { align: "end", description: "The share of good events over the window" },
      cell: analyticsCell(
        cellRenderer<SloRow, "percentage">("percentage", { format: { input: "percent", maximumFractionDigits: 3 } }),
      ),
    },
    {
      id: "dailyLevels",
      accessorFn: (slo: SloRow): number => slo.level,
      header: "90 days",
      size: 180,
      meta: { description: "The daily measured level over 90 days; sorts by the measured level" },
      cell: analyticsCell(
        cellRenderer<SloRow, "sparkline">("sparkline", {
          variant: "line",
          points: (slo: SloRow): readonly number[] => slo.dailyLevels,
          toneFor: stateTone,
          format: { maximumFractionDigits: 3 },
        }),
      ),
    },
    {
      accessorKey: "budgetLeft",
      header: "Budget left",
      size: 150,
      meta: { description: "The error budget the window has not spent, in percent" },
      cell: analyticsCell(
        cellRenderer<SloRow, "progress">("progress", {
          variant: "gauge",
          toneFor: stateTone,
          format: { maximumFractionDigits: 1 },
        }),
      ),
    },
    {
      accessorKey: "state",
      header: "State",
      size: 130,
      cell: analyticsCell(cellRenderer<SloRow, "status">("status", { options: STATES })),
    },
    {
      accessorKey: "muted",
      header: "Alerts",
      size: 130,
      cell: analyticsCell(
        cellRenderer<SloRow, "check">("check", {
          goodAnswer: "no",
          labels: { yes: "Muted", no: "On" },
          showLabel: true,
        }),
      ),
    },
  ];
}

/** What Undo puts back: a deleted SLO where it stood, or an SLO as it was before a mute. */
export type SloUndo =
  | { readonly kind: "delete"; readonly slo: SloRow; readonly index: number }
  | { readonly kind: "mute"; readonly slo: SloRow };

/** The SLOs, the last change Undo reverts, and the override. */
export interface SloBoard {
  readonly slos: readonly SloRow[];
  readonly last: SloUndo | null;
  readonly override: SloOverride;
}

/** What a row's menu, Undo or the override controls do to the board. */
export type SloChange =
  | { readonly kind: "mute"; readonly id: string }
  | { readonly kind: "delete"; readonly id: string }
  | { readonly kind: "undo" }
  | { readonly kind: "edit"; readonly edit: DataTableCellEdit }
  | { readonly kind: "objective"; readonly objective: number | null }
  | { readonly kind: "window"; readonly window: SloWindow | null };

/** An SLO with its own objective or window edited, and its level, budget and state worked out again. */
export function edited(slo: SloRow, edit: DataTableCellEdit): SloRow {
  const objective = edit.columnId === "objective" ? ObjectiveSchema.safeParse(edit.value) : null;
  if (objective !== null) return objective.success ? overridden(slo, { objective: objective.data, window: null }) : slo;
  const window = edit.columnId === "window" ? windowOf(String(edit.value)) : null;
  return window === null ? slo : overridden(slo, { objective: null, window });
}

/** The board with Undo's change reverted. */
function undone(board: SloBoard, last: SloUndo): SloBoard {
  const { slos } = board;
  if (last.kind === "delete") {
    return { ...board, last: null, slos: [...slos.slice(0, last.index), last.slo, ...slos.slice(last.index)] };
  }
  return { ...board, last: null, slos: slos.map((slo): SloRow => (slo.id === last.slo.id ? last.slo : slo)) };
}

/** The board after one change. */
export function sloBoardAfter(board: SloBoard, change: SloChange): SloBoard {
  const { slos } = board;
  switch (change.kind) {
    case "mute": {
      const before = slos.find((slo): boolean => slo.id === change.id);
      if (before === undefined) return board;
      return {
        ...board,
        last: { kind: "mute", slo: before },
        slos: slos.map((slo): SloRow => (slo.id === change.id ? { ...slo, muted: !slo.muted } : slo)),
      };
    }
    case "delete": {
      const index = slos.findIndex((slo): boolean => slo.id === change.id);
      const slo = slos.at(index);
      if (index === -1 || slo === undefined) return board;
      return { ...board, last: { kind: "delete", slo, index }, slos: slos.filter((_, at): boolean => at !== index) };
    }
    case "undo":
      return board.last === null ? board : undone(board, board.last);
    case "edit":
      return { ...board, slos: slos.map((slo): SloRow => (slo.id === change.edit.rowId ? edited(slo, change.edit) : slo)) };
    case "objective":
      return { ...board, override: { ...board.override, objective: change.objective } };
    case "window":
      return { ...board, override: { ...board.override, window: change.window } };
  }
}

/** The change a row action's command makes. */
export function sloChangeOf(command: GridRowActionCommand): SloChange {
  return command.actionId === "delete" ? { kind: "delete", id: command.rowId } : { kind: "mute", id: command.rowId };
}

/** What the notice above the table says of the last change. */
export function undoMessage(last: SloUndo): string {
  if (last.kind === "delete") return `${last.slo.name} deleted.`;
  return last.slo.muted ? `${last.slo.name} unmuted.` : `${last.slo.name} muted.`;
}

/** The board the example opens on: every SLO as measured. */
export function firstBoard(rows: readonly SloRow[]): SloBoard {
  return { slos: rows, last: null, override: { objective: null, window: null } };
}

/** The row actions: mute or unmute (whichever applies), and delete. */
const ACTIONS: readonly RowAction[] = [
  { id: "mute", label: "Mute alerts", visible: (row): boolean => !row.getValue<boolean>("muted") },
  { id: "unmute", label: "Unmute alerts", visible: (row): boolean => row.getValue<boolean>("muted") },
  { id: "delete", label: "Delete", destructive: true },
];

/** An SLO's name, for its menu, its detail toggle and its panel. */
const sloName: GridRowLabel = (row): string => row.getValue<string>("name");

/** A label and its value, in the detail panel's list. */
function Figure({ label, children }: { readonly label: string; readonly children: React.ReactNode }): React.JSX.Element {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

/** An SLO's detail: its 90-day trend drawn large, its objective, window, level and budget. */
function SloDetail({ slo }: { readonly slo: SloRow }): React.JSX.Element {
  return (
    <div className="grid gap-4 p-2 md:grid-cols-[2fr_1fr]">
      <div className="flex flex-col gap-2">
        <p className="text-sm text-muted-foreground">
          Daily level over {String(SLO_TREND_DAYS)} days, against an objective of{" "}
          {slo.objective.toLocaleString("en-MY", { maximumFractionDigits: 2 })}%.
        </p>
        <SparklineCell
          row={slo}
          value={null}
          density="spacious"
          config={{
            variant: "area",
            tone: stateTone(slo),
            points: (row: SloRow): readonly number[] => row.dailyLevels,
            format: { maximumFractionDigits: 3 },
          }}
        />
      </div>
      <dl className="grid grid-cols-2 gap-3">
        <Figure label="Window">{slo.window}</Figure>
        <Figure label="Measured">
          <PercentageCell row={slo} value={slo.level} config={{ format: { input: "percent", maximumFractionDigits: 3 } }} />
        </Figure>
        <Figure label="Error budget">
          <PercentageCell
            row={slo}
            value={100 - slo.objective}
            config={{ format: { input: "percent", maximumFractionDigits: 2 } }}
          />
        </Figure>
        <Figure label="Budget left">
          <ProgressCell
            row={slo}
            value={slo.budgetLeft}
            config={{ variant: "ring", tone: stateTone(slo), format: { maximumFractionDigits: 1 } }}
          />
        </Figure>
      </dl>
    </div>
  );
}

/** The features, built once: the table reads its list on the first render. */
/**
 * The figures with each state's tile (`exhausted`, `at-risk`, `healthy`) counting the SLOs of `records` in that state,
 * so the band follows the search, the filters and an override.
 */
export function stateFigures(figures: readonly ShowcaseKpi[], records: readonly SloRow[]): ShowcaseKpi[] {
  return figures.map((kpi: ShowcaseKpi): ShowcaseKpi => {
    const state = SloStateSchema.safeParse(kpi.id);
    if (!state.success) return kpi;
    const current = records.filter((slo: SloRow): boolean => slo.state === state.data).length;
    return { ...kpi, value: { ...kpi.value, current } };
  });
}

function sloFeatures(figures: readonly ShowcaseKpi[], dispatch: (change: SloChange) => void): readonly DataTableFeature[] {
  const port = localCommandPort<GridRowActionCommand>((command: GridRowActionCommand): void => dispatch(sloChangeOf(command)));
  return [
    scenarioKpiBand({
      label: "SLOs by state",
      schema: SloRowSchema,
      kpis: (records: readonly SloRow[]): readonly ShowcaseKpi[] => stateFigures(kpisOverRows(figures, records), records),
    }),
    filtering(),
    filterBuilder({
      columns: {
        state: { kind: "enum", options: STATE_OPTIONS },
        service: { kind: "text" },
        window: { kind: "enum", options: WINDOW_OPTIONS },
      },
    }),
    quickFilters({ presets: choicePresets("state", STATE_OPTIONS), labels: { presets: "SLO state" } }),
    globalSearch(),
    sorting(),
    columnVisibility(),
    columnPinning(),
    keyboardNavigation(),
    // Each cell edit is the SLO's own. The toolbar's Undo edit and Redo edit step through edits, and the notice's Undo
    // takes back the last mute or delete, so each button says which it is.
    editing({
      onCellEdit: (edit: DataTableCellEdit): void => dispatch({ kind: "edit", edit }),
      rowLabel: sloName,
      labels: { undo: "Undo edit", redo: "Redo edit" },
    }),
    // TODO(#51 engine): one history over edits, mutes and deletes, in place of the two Undos.
    rowActions({ actions: ACTIONS, port, rowLabel: sloName }),
    detailPanel({
      rowLabel: sloName,
      render: (row): React.ReactNode => withRecord(SloRowSchema, row, (slo: SloRow): React.ReactNode => <SloDetail slo={slo} />),
    }),
  ];
}

/** The SLO name pinned at the start, and the least budget left first. */
const INITIAL_STATE: Partial<GridState> = {
  columnPinning: { start: ["name"], end: [] },
  sorting: [{ id: "budgetLeft", desc: false }],
};

/** What "As set" is, in a control's value. */
const AS_SET = "as-set";

/** The objectives the control offers, in percent. */
export const OBJECTIVES: readonly number[] = [99, 99.5, 99.9, 99.95];

/** The windows the control offers. */
export const WINDOWS: readonly SloWindow[] = ["7d", "28d", "30d", "90d"];

/** The objective a control's pressed value names, or `null` for "As set". */
export function objectiveOf(pressed: string): number | null {
  return OBJECTIVES.find((objective): boolean => String(objective) === pressed) ?? null;
}

/** The window a control's pressed value names, or `null` for "As set". */
export function windowOf(pressed: string): SloWindow | null {
  return WINDOWS.find((window): boolean => window === pressed) ?? null;
}

/** The props of {@link OverrideControl}. */
interface OverrideControlProps {
  readonly label: string;
  readonly value: string;
  readonly options: readonly { readonly value: string; readonly label: string }[];
  readonly onChange: (pressed: string) => void;
}

/** One segmented control of the override: "As set" and each option. A press on the pressed option changes nothing. */
function OverrideControl({ label, value, options, onChange }: OverrideControlProps): React.JSX.Element {
  const id = React.useId();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span id={id} className="text-sm text-muted-foreground">
        {label}
      </span>
      <ToggleGroup
        aria-labelledby={id}
        variant="outline"
        size="sm"
        spacing={0}
        value={[value]}
        onValueChange={(pressed: readonly string[]): void => {
          const [next] = pressed;
          if (next !== undefined) onChange(next);
        }}
      >
        {[{ value: AS_SET, label: "As set" }, ...options].map((option): React.JSX.Element => (
          <ToggleGroupItem key={option.value} value={option.value}>
            {option.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}

/** The objective control's options. */
const OBJECTIVE_OPTIONS = OBJECTIVES.map((objective) => ({
  value: String(objective),
  label: `${objective.toLocaleString("en-MY", { maximumFractionDigits: 2 })}%`,
}));

/** The window control's options. */
const WINDOW_OPTIONS = WINDOWS.map((window) => ({ value: window, label: window }));

/**
 * Scenario 4. The band counts the SLOs the search leaves, by state. Set one objective or one window for every SLO
 * and the level, budget and state are worked out again from the daily levels. Each row's menu mutes, unmutes or
 * deletes an SLO, with Undo; its toggle opens the 90-day trend in full.
 */
export function DataTableScenario04Example(): React.JSX.Element {
  // analytics: wired by the analytics track. The overrides (the API has no undo) and the key figures of the rows shown still run in the browser, over every row, until the
  // analytics track gives this table a server port.
  const stored = useShowcaseDatasetRowsForAnalytics(SLO_DATASET, SloRowSchema);
  const kpis = showcaseKpisOf(useShowcaseDatasetMeta(SLO_DATASET).kpis);
  const [board, dispatch] = React.useReducer(sloBoardAfter, stored, firstBoard);
  const [features] = React.useState((): readonly DataTableFeature[] => sloFeatures(kpis, dispatch));
  const { last, override } = board;
  const rows = board.slos.map((slo): SloRow => overridden(slo, override));
  const lockObjective = override.objective !== null;
  const lockWindow = override.window !== null;
  const columns = React.useMemo(
    (): readonly DataTableColumnDef<SloRow>[] => sloColumns({ objective: lockObjective, window: lockWindow }),
    [lockObjective, lockWindow],
  );

  return (
    <div className="flex w-full flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2" data-slot="scenario-override">
        <OverrideControl
          label="Objective for every SLO"
          value={override.objective === null ? AS_SET : String(override.objective)}
          options={OBJECTIVE_OPTIONS}
          onChange={(pressed: string): void => dispatch({ kind: "objective", objective: objectiveOf(pressed) })}
        />
        <OverrideControl
          label="Window for every SLO"
          value={override.window ?? AS_SET}
          options={WINDOW_OPTIONS}
          onChange={(pressed: string): void => dispatch({ kind: "window", window: windowOf(pressed) })}
        />
      </div>
      {last === null ? null : (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 py-2 text-sm"
          data-slot="scenario-undo"
        >
          <span>{undoMessage(last)}</span>
          <Button variant="link" size="sm" onClick={(): void => dispatch({ kind: "undo" })}>
            Undo
          </Button>
        </div>
      )}
      <DataTable
        data={rows}
        columns={columns}
        getRowId={(slo: SloRow): string => slo.id}
        aria-label="Service-level objectives"
        features={features}
        initialState={INITIAL_STATE}
      />
    </div>
  );
}
