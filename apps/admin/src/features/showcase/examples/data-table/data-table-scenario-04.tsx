// ReUI Advanced scenario 4, SLO Reliability Index (PRESETS.md §4): 18 service-level objectives with a 90-day trend of
// the measured level, the error budget left as a gauge, and a band of counts by state. Two controls above the table
// set one objective or one window for every SLO: the API measures every SLO again under that what-if (#51, D4), so
// the level, the budget, the state, the sort and the band follow, and nothing is stored. Each SLO's own objective and
// window also edit in their cells (Enter or a double-click), with the table's Undo and Redo; the API measures the SLO
// again on the change. Exhausted, At risk and Healthy over the table show one state at a time. A row's menu mutes,
// unmutes or deletes an SLO on the API, with Undo; a row's detail panel shows its trend in full.
//
// The plain path: the scenario is a list of records with row menus and detail panels, which only the plain table
// has; the API sorts, filters, searches and counts, and the band is its count of each state among the rows the search
// and the filters leave. The states are quick-filter presets over the filter builder's tree, which `quickFilters()`
// needs; the builder also offers the service and the window.

import type { GridMatch, GridSort, ShowcaseSloWhatIf } from "@repo/contracts";
import { SLO_TREND_DAYS, type SloRow, SloRowSchema, SloStateSchema } from "@repo/contracts/showcase";
import type { CellTone, GridCellEditCommand } from "@repo/ui-kit-logic";
import { Button } from "@repo/ui/components/button";
import {
  analyticsCell,
  columnPinning,
  columnVisibility,
  DataTable,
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
  PercentageCell,
  ProgressCell,
  SparklineCell,
  type StatusCellOption,
} from "@repo/ui/components/data-table-cells/data-table-cells";
import { ToggleGroup, ToggleGroupItem } from "@repo/ui/components/toggle-group";
import * as React from "react";
import { z } from "zod";

import {
  type ShowcaseDatasetFigure,
  type ShowcaseGroupFigures,
  type ShowcaseRowWrite,
  useShowcaseDatasetGroupFigures,
  useShowcaseDatasetMeta,
  useShowcaseDatasetSource,
  useShowcaseRowCommands,
} from "@/features/showcase/application/showcase-dataset-source";
import { useOrderedShowcaseSource } from "@/features/showcase/application/showcase-ordered-source";
import { type ShowcaseKpi, showcaseKpisOf } from "@/features/showcase/utils/showcase-presentation";

import { choicePresets, recordOf, ScenarioKpiBand, serverKpiBand, withRecord } from "./data-table-scenario-parts";

/** The dataset the scenario reads: the 18 SLOs, on the API. */
export const SLO_DATASET = "slo-reliability-index";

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

/** The objective and the window set for every SLO, or `null` to keep each SLO's own. */
export interface SloOverride {
  readonly objective: number | null;
  readonly window: SloWindow | null;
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

/** The override as the API takes it: the parts set, each left out when "As set". */
export function whatIfOf(override: SloOverride): ShowcaseSloWhatIf {
  const { objective, window } = override;
  return { ...(objective === null ? {} : { objective }), ...(window === null ? {} : { window }) };
}

/**
 * The sort the API runs: the 90-day trend sorts by the measured level behind it, so a sort by it is a sort by the
 * level (once, when the level is sorted as well).
 */
export function levelSorting(sorts: readonly GridSort[]): readonly GridSort[] {
  const named = sorts.map((sort: GridSort): GridSort => (sort.field === "dailyLevels" ? { ...sort, field: "level" } : sort));
  return named.filter((sort: GridSort, at: number): boolean => named.findIndex(({ field }) => field === sort.field) === at);
}

/** An SLO's alerts muted or unmuted, by the menu or Undo. */
export interface MuteSloCommand extends GridCommandBase<"mute-slo"> {
  readonly rowId: string;
  readonly muted: boolean;
}

/** An SLO to delete, or a deleted one to put back (Undo). */
export interface SloRowCommand extends GridCommandBase<"delete-slo" | "restore-slo"> {
  readonly rowId: string;
}

/**
 * What the SLOs' command port carries: an objective or window edited in its cell, a mute, a delete and its Undo. The
 * menu's actions send their own commands, so a plain row action carries nothing.
 */
export type SloCommand = GridCellEditCommand | GridRowActionCommand | MuteSloCommand | SloRowCommand;

/**
 * The writes of a command on the API, or `null` for a plain row action, an edit of another cell, or a value that is no
 * objective or window.
 * A change of an SLO's objective or window is measured again by the API, which works out its level, budget and state.
 */
export function sloWrites(command: SloCommand): readonly ShowcaseRowWrite[] | null {
  const datasetId = SLO_DATASET;
  const { rowId } = command;
  switch (command.type) {
    case "cell.edit": {
      const objective = command.columnId === "objective" ? ObjectiveSchema.safeParse(command.value) : null;
      if (objective !== null) {
        return objective.success
          ? [{ datasetId, rowId, columnId: "objective", changes: { objective: objective.data }, version: null }]
          : null;
      }
      const window = command.columnId === "window" ? windowOf(String(command.value)) : null;
      return window === null ? null : [{ datasetId, rowId, columnId: "window", changes: { window }, version: null }];
    }
    case "mute-slo":
      return [{ datasetId, rowId, changes: { muted: command.muted }, version: null }];
    case "delete-slo":
      return [{ kind: "remove", datasetId, rowId, version: null }];
    case "restore-slo":
      return [{ kind: "restore", datasetId, rowId }];
    case "row.action":
      return null;
  }
}

/** What Undo takes back: a delete, or a mute or unmute, of the SLO named. */
export type SloUndo =
  | { readonly kind: "delete"; readonly rowId: string; readonly name: string }
  | { readonly kind: "mute"; readonly rowId: string; readonly name: string; readonly muted: boolean };

/** What the notice above the table says of the last change. */
export function undoMessage(last: SloUndo): string {
  if (last.kind === "delete") return `${last.name} deleted.`;
  return last.muted ? `${last.name} muted.` : `${last.name} unmuted.`;
}

/** The command that takes a change back: a deleted SLO restored, or its alerts set back as they were. */
export function undoCommand(last: SloUndo): SloCommand {
  const commandId = crypto.randomUUID();
  if (last.kind === "delete") return { type: "restore-slo", commandId, rowId: last.rowId };
  return { type: "mute-slo", commandId, rowId: last.rowId, muted: !last.muted };
}

/** Runs `act` on a grid row's SLO; a row that holds something else is left. */
export function withSlo<TOriginal>(row: { readonly original: TOriginal }, act: (slo: SloRow) => void): void {
  const slo = recordOf(SloRowSchema, row);
  if (slo !== null) act(slo);
}

/** Sends a command about an SLO, and tells `onDone` what Undo takes back once the API applied it. */
export async function changeSlo(
  port: GridCommandPort<SloCommand>,
  command: MuteSloCommand | SloRowCommand,
  undo: SloUndo,
  onDone: (undo: SloUndo) => void,
): Promise<void> {
  const result = await port.execute(command, {});
  if (result.kind === "applied") onDone(undo);
}

/** The row actions: mute or unmute (whichever applies), and delete, each on the API with Undo. */
function sloActions(port: GridCommandPort<SloCommand>, onDone: (undo: SloUndo) => void): readonly RowAction[] {
  /** Mutes or unmutes a row's SLO. */
  const mute = <TOriginal,>(row: { readonly original: TOriginal }, muted: boolean): void => {
    withSlo(row, (slo: SloRow): void => {
      const command: MuteSloCommand = { type: "mute-slo", commandId: crypto.randomUUID(), rowId: slo.id, muted };
      void changeSlo(port, command, { kind: "mute", rowId: slo.id, name: slo.name, muted }, onDone);
    });
  };
  return [
    {
      id: "mute",
      label: "Mute alerts",
      visible: (row): boolean => !row.getValue<boolean>("muted"),
      onSelect: (row): void => mute(row, true),
    },
    {
      id: "unmute",
      label: "Unmute alerts",
      visible: (row): boolean => row.getValue<boolean>("muted"),
      onSelect: (row): void => mute(row, false),
    },
    {
      id: "delete",
      label: "Delete",
      destructive: true,
      onSelect: (row): void => {
        withSlo(row, (slo: SloRow): void => {
          const command: SloRowCommand = { type: "delete-slo", commandId: crypto.randomUUID(), rowId: slo.id };
          void changeSlo(port, command, { kind: "delete", rowId: slo.id, name: slo.name }, onDone);
        });
      },
    },
  ];
}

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

/** The what-if the band counts under: the table's, set above it. */
const SloWhatIfContext = React.createContext<ShowcaseSloWhatIf>({});

/** No figure beyond each group's count. */
const NO_FIGURES: readonly ShowcaseDatasetFigure[] = [];

/**
 * The figures with each state's tile (`exhausted`, `at-risk`, `healthy`) counting the SLOs in that state, and a count
 * of every SLO (`slos`) the total, from the API's groups by state over the rows shown.
 */
export function stateFigures(figures: readonly ShowcaseKpi[], groups: ReadonlyMap<string, ShowcaseGroupFigures>): ShowcaseKpi[] {
  const total = [...groups.values()].reduce((sum: number, group: ShowcaseGroupFigures): number => sum + group.rowCount, 0);
  return figures.map((kpi: ShowcaseKpi): ShowcaseKpi => {
    const state = SloStateSchema.safeParse(kpi.id);
    const current = state.success ? (groups.get(state.data)?.rowCount ?? 0) : kpi.source?.aggregation === "count" ? total : null;
    return current === null ? kpi : { ...kpi, value: { ...kpi.value, current } };
  });
}

/** The band of counts by state, worked out by the API over the SLOs the search and the filters leave, under the what-if. */
function SloStateBand({ kpis, match }: { readonly kpis: readonly ShowcaseKpi[]; readonly match: GridMatch }): React.JSX.Element {
  const whatIf = React.useContext(SloWhatIfContext);
  const groups = useShowcaseDatasetGroupFigures(SLO_DATASET, "state", NO_FIGURES, match, whatIf);
  return <ScenarioKpiBand label="SLOs by state" kpis={stateFigures(kpis, groups)} />;
}

/** The features, built once: the table reads its list on the first render. */
function sloFeatures(
  figures: readonly ShowcaseKpi[],
  port: GridCommandPort<SloCommand>,
  onDone: (undo: SloUndo) => void,
): readonly DataTableFeature[] {
  return [
    serverKpiBand((match: GridMatch): React.ReactNode => <SloStateBand kpis={figures} match={match} />),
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
    // Each cell edit is the SLO's own, saved on the API, which measures it again. The toolbar's Undo edit and Redo
    // edit step through edits, and the notice's Undo takes back the last mute or delete, so each button says which.
    editing({ port, rowLabel: sloName, labels: { undo: "Undo edit", redo: "Redo edit" } }),
    // TODO(#51 engine): one history over edits, mutes and deletes, in place of the two Undos.
    rowActions({ actions: sloActions(port, onDone), port, rowLabel: sloName }),
    detailPanel({
      rowLabel: sloName,
      render: (row): React.ReactNode => withRecord(SloRowSchema, row, (slo: SloRow): React.ReactNode => <SloDetail slo={slo} />),
    }),
  ];
}

/**
 * The SLO name pinned at the start, and the least budget left first. The table has no pager, so one page holds every
 * SLO (a grid's page is 10 rows unless it says).
 */
const INITIAL_STATE: Partial<GridState> = {
  columnPinning: { start: ["name"], end: [] },
  sorting: [{ id: "budgetLeft", desc: false }],
  pagination: { kind: "offset", pageIndex: 0, pageSize: 100 },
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

/** No override: every SLO as set. */
const AS_MEASURED: SloOverride = { objective: null, window: null };

/**
 * Scenario 4. The band counts the SLOs the search leaves, by state. Set one objective or one window for every SLO and
 * the API measures each one again from its daily levels: the level, budget and state, the sort and the band follow.
 * Each row's menu mutes, unmutes or deletes an SLO, with Undo; its toggle opens the 90-day trend in full.
 */
export function DataTableScenario04Example(): React.JSX.Element {
  const [override, setOverride] = React.useState<SloOverride>(AS_MEASURED);
  const whatIf = whatIfOf(override);
  const source = useOrderedShowcaseSource(useShowcaseDatasetSource(SLO_DATASET, SloRowSchema, { whatIf }), levelSorting);
  const kpis = showcaseKpisOf(useShowcaseDatasetMeta(SLO_DATASET).kpis);
  const port = useShowcaseRowCommands(sloWrites);
  const [last, setLast] = React.useState<SloUndo | null>(null);
  const [features] = React.useState((): readonly DataTableFeature[] => sloFeatures(kpis, port, setLast));
  const lockObjective = override.objective !== null;
  const lockWindow = override.window !== null;
  const columns = React.useMemo(
    (): readonly DataTableColumnDef<SloRow>[] => sloColumns({ objective: lockObjective, window: lockWindow }),
    [lockObjective, lockWindow],
  );
  /** Takes the last change back, and drops the notice. */
  const undo = (change: SloUndo): void => {
    setLast(null);
    void port.execute(undoCommand(change), {});
  };

  return (
    <div className="flex w-full flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2" data-slot="scenario-override">
        <OverrideControl
          label="Objective for every SLO"
          value={override.objective === null ? AS_SET : String(override.objective)}
          options={OBJECTIVE_OPTIONS}
          onChange={(pressed: string): void => setOverride({ ...override, objective: objectiveOf(pressed) })}
        />
        <OverrideControl
          label="Window for every SLO"
          value={override.window ?? AS_SET}
          options={WINDOW_OPTIONS}
          onChange={(pressed: string): void => setOverride({ ...override, window: windowOf(pressed) })}
        />
      </div>
      {last === null ? null : (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 py-2 text-sm"
          data-slot="scenario-undo"
        >
          <span>{undoMessage(last)}</span>
          <Button variant="link" size="sm" onClick={(): void => undo(last)}>
            Undo
          </Button>
        </div>
      )}
      <SloWhatIfContext.Provider value={whatIf}>
        <DataTable
          source={source}
          columns={columns}
          getRowId={(slo: SloRow): string => slo.id}
          aria-label="Service-level objectives"
          features={features}
          initialState={INITIAL_STATE}
        />
      </SloWhatIfContext.Provider>
    </div>
  );
}
