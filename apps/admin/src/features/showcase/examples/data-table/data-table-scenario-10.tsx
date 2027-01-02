// ReUI Advanced scenario 10, Technician Capacity (PRESETS.md §10): 20 technicians by the 31 days of December 2026.
// A working day shows its booked hours as a heat tint (amber for overtime, green for a free day); a weekend or
// Christmas Day shows an Off or Holiday chip. Each day's header carries the day's load across the team, and the band of
// key figures rolls up booked hours, capacity and utilisation; the API sums both, and sorts by any day.
//
// The plain path, through `matrixPreset()`: 31 day columns need the pinned name and utilisation, a window over the
// columns and a bounded height, none of which the analytics view draws. So the day-state tints are the renderers' own
// tones rather than `conditionalFormatting()`, and the daily load sits in each day's header rather than a `totals()`
// row (both draw only in the analytics view). A day cell is the one column here that is not a single renderer: it is
// the heatmap on a working day and a chip on a day off, so it composes the kit's HeatmapCell and ChipsCell.

import { GRID_MAX_ANALYTICS_MEASURES } from "@repo/contracts";
import {
  TECHNICIAN_CAPACITY_DAYS,
  TECHNICIAN_WORKDAY_HOURS,
  technicianHoursField,
  type TechnicianCapacityRow,
  TechnicianCapacityRowSchema,
} from "@repo/contracts/showcase";
import type { CellTone } from "@repo/ui-kit-logic";
import type { BadgeVariant } from "@repo/ui/components/badge";
import {
  analyticsCell,
  columnVisibility,
  DataTable,
  matrixPreset,
  sorting,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridState,
} from "@repo/ui/components/data-table";
import { cellRenderer, ChipsCell, HeatmapCell, type CellChip } from "@repo/ui/components/data-table-cells/data-table-cells";
import * as React from "react";

import {
  figureKey,
  type ShowcaseDatasetFigure,
  useShowcaseDatasetFigures,
  useShowcaseDatasetMeta,
  useShowcaseDatasetSource,
} from "@/features/showcase/application/showcase-dataset-source";
import { type ShowcaseKpi, showcaseKpisOf } from "@/features/showcase/utils/showcase-presentation";

import { EVERY_ROW, kpiFigures, kpisFromFigures } from "./data-table-scenario-kit-16-30";
import { ScenarioKpiBand, serverKpiBand } from "./data-table-scenario-parts";

/** The dataset the scenario reads: the 20 technicians, on the API. */
export const TECHNICIAN_DATASET = "technician-capacity";

/** A day's state. */
export type DayState = TechnicianCapacityRow["dayStates"][string];

/** The most hours a day can hold: the heat scale's top. */
const MOST_HOURS = 12;

/** A day's short header: "Tue 1", for the calendar date alone, never shifted by a zone. */
const DAY_HEADER = new Intl.DateTimeFormat("en-MY", { weekday: "short", day: "numeric", timeZone: "UTC" });
/** A day's description: "Tuesday, 1 December 2026". */
const DAY_NAME = new Intl.DateTimeFormat("en-MY", { dateStyle: "full", timeZone: "UTC" });

/** A calendar date (`YYYY-MM-DD`) as a UTC instant, for the formats above. */
function dateOf(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

/** A technician's state on a day; a day outside the month reads as off. */
export function stateOn(technician: TechnicianCapacityRow, day: string): DayState {
  return technician.dayStates[day] ?? "off";
}

/** A technician's booked hours on a day. */
export function hoursOn(technician: TechnicianCapacityRow, day: string): number {
  return technician.hours[day] ?? 0;
}

/** The value of a day's column: the day's booked hours, which the grid sorts by (on the API). */
export function hoursOf(day: string): (technician: TechnicianCapacityRow) => number {
  return (technician: TechnicianCapacityRow): number => hoursOn(technician, day);
}

/** The tint of a working day: amber for overtime, green for a free day, blue for booked hours. */
export function dayTone(state: DayState): CellTone {
  if (state === "overtime") return "warning";
  return state === "available" ? "success" : "info";
}

/** The tint of a month's utilisation: amber past capacity, blue otherwise. */
export function utilisationTone(technician: TechnicianCapacityRow): CellTone {
  return technician.utilisation > 100 ? "warning" : "info";
}

/** The words of a day's state. */
export function dayStateLabel(state: DayState): string {
  switch (state) {
    case "booked":
      return "Booked";
    case "available":
      return "Available";
    case "overtime":
      return "Overtime";
    case "off":
      return "Off";
    case "holiday":
      return "Holiday";
  }
}

/** The chip of a day nobody works: off, or a public holiday. */
export function dayOffChips(state: DayState): readonly CellChip[] {
  return [{ label: dayStateLabel(state), variant: state === "holiday" ? "violet" : "secondary" }];
}

/** The badge each skill wears. */
export function skillVariant(skill: TechnicianCapacityRow["skill"]): BadgeVariant {
  switch (skill) {
    case "HVAC":
      return "blue";
    case "Electrical":
      return "yellow";
    case "Plumbing":
      return "teal";
    case "Lifts":
      return "violet";
    case "Fire safety":
      return "red";
  }
}

/** One technician's day: the booked hours as a heat tint on a working day, a chip on a day off. */
export function TechnicianDay({
  technician,
  day,
}: {
  readonly technician: TechnicianCapacityRow;
  readonly day: string;
}): React.JSX.Element {
  const state = stateOn(technician, day);
  if (state === "off" || state === "holiday") {
    return (
      <ChipsCell row={technician} value={null} config={{ chips: (): readonly CellChip[] => dayOffChips(state), maxVisible: 1 }} />
    );
  }
  return (
    <span className="flex w-full flex-col" title={dayStateLabel(state)}>
      <HeatmapCell
        row={technician}
        value={hoursOn(technician, day)}
        config={{ min: 0, max: MOST_HOURS, tone: dayTone(state), format: { maximumFractionDigits: 0 } }}
      />
      <span className="sr-only">{dayStateLabel(state)}</span>
    </span>
  );
}

/** The figures of the day headers: each day's booked hours, summed by the API over the team. */
const DAILY_LOAD_FIGURES: readonly ShowcaseDatasetFigure[] = TECHNICIAN_CAPACITY_DAYS.map(
  (day: string): ShowcaseDatasetFigure => ({ field: technicianHoursField(day), aggregation: "sum" }),
);
/** The most measures one analytics request takes, so the month's loads are asked for in two halves. */
const LOADS_PER_REQUEST = GRID_MAX_ANALYTICS_MEASURES;

/** The month's day loads, worked out by the API in two requests of at most 16 days each. */
function useDailyLoads(): ReadonlyMap<string, number> {
  const first = useShowcaseDatasetFigures(TECHNICIAN_DATASET, DAILY_LOAD_FIGURES.slice(0, LOADS_PER_REQUEST));
  const rest = useShowcaseDatasetFigures(TECHNICIAN_DATASET, DAILY_LOAD_FIGURES.slice(LOADS_PER_REQUEST));
  return React.useMemo((): ReadonlyMap<string, number> => new Map([...first, ...rest]), [first, rest]);
}

/** The day loads the API worked out, by `figureKey`; the headers read them. */
const DailyLoads = React.createContext<ReadonlyMap<string, number>>(new Map());

/** A day's load among the figures: the hours booked that day across the team, 0 when the API gave none. */
export function dailyLoad(figures: ReadonlyMap<string, number>, day: string): number {
  return figures.get(figureKey({ field: technicianHoursField(day), aggregation: "sum" })) ?? 0;
}

/** A day's header: its short name and the hours booked that day across the team. */
function DayHeader({ day }: { readonly day: string }): React.JSX.Element {
  const load = dailyLoad(React.use(DailyLoads), day);
  return (
    <span className="flex flex-col items-end leading-tight">
      <span>{DAY_HEADER.format(dateOf(day))}</span>
      <span className="text-xs font-normal text-muted-foreground tabular-nums">
        <span className="sr-only">, load </span>
        {load.toLocaleString("en-MY")} h
      </span>
    </span>
  );
}

/** One column per day of the month, on the day's own field, so the API sorts by it. */
const DAY_COLUMNS: readonly DataTableColumnDef<TechnicianCapacityRow>[] = TECHNICIAN_CAPACITY_DAYS.map(
  (day): DataTableColumnDef<TechnicianCapacityRow> => ({
    id: technicianHoursField(day),
    accessorFn: hoursOf(day),
    header: (): React.JSX.Element => <DayHeader day={day} />,
    size: 112,
    sortDescFirst: true,
    meta: {
      label: DAY_NAME.format(dateOf(day)),
      align: "end",
      description: `${DAY_NAME.format(dateOf(day))}: booked hours, and the day's load across the team`,
    },
    cell: ({ row }): React.JSX.Element => <TechnicianDay technician={row.original} day={day} />,
  }),
);

/** The columns: who, how busy, the days, then the month's hours. */
const COLUMNS: readonly DataTableColumnDef<TechnicianCapacityRow>[] = [
  { accessorKey: "name", header: "Technician", size: 200 },
  {
    accessorKey: "utilisation",
    header: "Utilisation",
    size: 170,
    meta: { description: `Booked hours over capacity (${String(TECHNICIAN_WORKDAY_HOURS)} h a working day); goal 85 %` },
    cell: analyticsCell(
      cellRenderer<TechnicianCapacityRow, "progress">("progress", {
        max: 100,
        target: 85,
        toneFor: utilisationTone,
        format: { maximumFractionDigits: 0 },
      }),
    ),
  },
  {
    accessorKey: "skill",
    header: "Skill",
    size: 130,
    cell: analyticsCell(
      cellRenderer<TechnicianCapacityRow, "badge">("badge", {
        variantFor: (technician: TechnicianCapacityRow): BadgeVariant => skillVariant(technician.skill),
      }),
    ),
  },
  { accessorKey: "base", header: "Base", size: 150 },
  ...DAY_COLUMNS,
  {
    accessorKey: "bookedHours",
    header: "Booked",
    size: 110,
    meta: { align: "end", description: "Hours booked in the month" },
    cell: analyticsCell(cellRenderer<TechnicianCapacityRow, "number">("number", {})),
  },
  {
    accessorKey: "capacityHours",
    header: "Capacity",
    size: 110,
    meta: { align: "end", description: "Working days in the month times the working day" },
    cell: analyticsCell(cellRenderer<TechnicianCapacityRow, "number">("number", {})),
  },
];

/** Name and utilisation pinned at the start, busiest first; every technician on the one page. */
const INITIAL_STATE: Partial<GridState> = {
  pagination: EVERY_ROW,
  columnPinning: { start: ["name", "utilisation"], end: [] },
  sorting: [{ id: "utilisation", desc: true }],
};

/** The key figures of the month, the booked hours and capacity worked out by the API over the current rows. */
function CapacityKpiBand({ kpis }: { readonly kpis: readonly ShowcaseKpi[] }): React.JSX.Element {
  const figures = useShowcaseDatasetFigures(TECHNICIAN_DATASET, kpiFigures(kpis));
  return <ScenarioKpiBand label="Key figures of the month" kpis={kpisFromFigures(kpis, figures)} />;
}

/** The features, built once: the table reads its list on the first render. */
function capacityFeatures(kpis: readonly ShowcaseKpi[]): readonly DataTableFeature[] {
  return [
    serverKpiBand((): React.ReactNode => <CapacityKpiBand kpis={kpis} />),
    sorting(),
    ...matrixPreset(),
    columnVisibility(),
    // TODO(#51 engine): totals() on the plain path — a daily-load row under the matrix (the day headers carry it now).
  ];
}

/**
 * Scenario 10. Scroll the month sideways: the technician and utilisation stay pinned. Each day's header shows the
 * hours booked across the team; sort by utilisation, booked hours or a day to see who is busiest.
 */
export function DataTableScenario10Example(): React.JSX.Element {
  // The API sorts and pages the technicians, and sums each day's hours over the team.
  const source = useShowcaseDatasetSource(TECHNICIAN_DATASET, TechnicianCapacityRowSchema);
  const loads = useDailyLoads();
  const kpis = showcaseKpisOf(useShowcaseDatasetMeta(TECHNICIAN_DATASET).kpis);
  const [features] = React.useState((): readonly DataTableFeature[] => capacityFeatures(kpis));
  return (
    <div className="flex w-full flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        Each working day shows its booked hours, darker for more: amber is overtime, green a free day. Weekends and Christmas Day
        show Off or Holiday.
      </p>
      <DailyLoads value={loads}>
        <DataTable
          source={source}
          columns={COLUMNS}
          getRowId={(technician: TechnicianCapacityRow): string => technician.id}
          aria-label="Technician capacity, December 2026"
          features={features}
          initialState={INITIAL_STATE}
          maxHeight={560}
        />
      </DailyLoads>
    </div>
  );
}
