// Advanced scenario 22, Job Schedule (#51, PRESETS.md): eight crews against four weeks of workdays. Each day cell holds
// the crew's jobs as hour chips ("6 h Bangsar Terrace"), with Delivery and Inspection marks and a "Double booked" chip
// when two jobs run past the eight-hour day. Each day's header carries the daily load, every crew's hours summed by
// the API for that day (a field of its own, `hours-2026-12-01`; #51, D1) against the crews' capacity. `matrixPreset()` pins the crew at the start and the hours at the end, windows the 20 day columns
// and the rows, and makes the table a grid.
//
// PRESETS.md also lists `editing()` (move a job), `history()` and a slide to make up lost days. DataTable has no cell
// editing or undo yet, so this board reads the schedule only; the lost days are a figure per crew, and the Lost days
// header carries every crew's lost days, summed by the API.

import { GRID_MAX_ANALYTICS_MEASURES } from "@repo/contracts";
import {
  flatField,
  JOB_CREW_COUNT,
  JOB_DAY_HOURS,
  JOB_SCHEDULE_DAYS,
  type JobScheduleDay,
  type JobScheduleRow,
  JobScheduleRowSchema,
} from "@repo/contracts/showcase";
import { Badge, type BadgeVariant } from "@repo/ui/components/badge";
import {
  analyticsCell,
  DataTable,
  matrixPreset,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridState,
} from "@repo/ui/components/data-table";
import { cellRenderer, type CellChip } from "@repo/ui/components/data-table-cells/data-table-cells";
import * as React from "react";

import {
  figureKey,
  type ShowcaseDatasetFigure,
  useShowcaseDatasetFigures,
  useShowcaseDatasetMeta,
  useShowcaseDatasetSource,
} from "@/features/showcase/application/showcase-dataset-source";
import { type ShowcaseKpi, showcaseKpisOf } from "@/features/showcase/utils/showcase-presentation";

import { kpiFigures, kpisFromFigures, SHOWCASE_LOCALE, ScenarioKpiBand } from "./data-table-scenario-kit-16-30";

/** One line of the board: a crew. */
export type ScheduleLine = JobScheduleRow;

/** The dataset the scenario reads: the eight crews, on the API. */
export const JOB_SCHEDULE_DATASET = "job-schedule";

/** Workdays in a week: the day columns are grouped by week. */
const DAYS_PER_WEEK = 5;

/** The share of the crews' capacity from which a day's load is flagged. */
const BUSY_SHARE = 0.9;

/** The day cell of a day nobody booked. */
const FREE_DAY: JobScheduleDay = { jobs: [], hours: 0, delivery: false, inspection: false, doubleBooked: false };

/** The crews' hours in a day, all together: the daily load's capacity. */
export const CREW_CAPACITY_HOURS: number = JOB_CREW_COUNT * JOB_DAY_HOURS;

/** A line's day; a day off the board is a free one. */
export function dayOf(line: JobScheduleRow, day: string): JobScheduleDay {
  return line.days[day] ?? FREE_DAY;
}

/** The field of a crew's hours on a day: `hours-2026-12-01`. */
export function dayHoursField(day: string): string {
  return flatField("hours", day);
}

/** The figures of the day headers: each day's hours, summed by the API over the crews. */
const DAILY_LOAD_FIGURES: readonly ShowcaseDatasetFigure[] = JOB_SCHEDULE_DAYS.map((day: string): ShowcaseDatasetFigure => ({
  field: dayHoursField(day),
  aggregation: "sum",
}));

/** The figure of the Lost days header: every crew's lost days, summed by the API. */
const LOST_DAYS_FIGURE: ShowcaseDatasetFigure = { field: "lostDays", aggregation: "sum" };

/**
 * The four weeks' day loads and the lost days' total, worked out by the API in two requests of at most 16 figures
 * each.
 */
function useDailyLoads(): ReadonlyMap<string, number> {
  const first = useShowcaseDatasetFigures(JOB_SCHEDULE_DATASET, DAILY_LOAD_FIGURES.slice(0, GRID_MAX_ANALYTICS_MEASURES));
  const rest = useShowcaseDatasetFigures(JOB_SCHEDULE_DATASET, [
    ...DAILY_LOAD_FIGURES.slice(GRID_MAX_ANALYTICS_MEASURES),
    LOST_DAYS_FIGURE,
  ]);
  return React.useMemo((): ReadonlyMap<string, number> => new Map([...first, ...rest]), [first, rest]);
}

/** The day loads and the lost days' total the API worked out, by `figureKey`; the headers read them. */
const DailyLoads = React.createContext<ReadonlyMap<string, number>>(new Map());

/** Every crew's lost days among the figures; `null` until the API has summed them. */
export function lostDaysTotal(figures: ReadonlyMap<string, number>): number | null {
  return figures.get(figureKey(LOST_DAYS_FIGURE)) ?? null;
}

/** A day's load among the figures: every crew's hours that day, 0 when the API gave none. */
export function dailyLoad(figures: ReadonlyMap<string, number>, day: string): number {
  return figures.get(figureKey({ field: dayHoursField(day), aggregation: "sum" })) ?? 0;
}

/** A day's load against the crews' capacity, as a chip that stands out from 90 % of it. */
export function loadChip(hours: number): CellChip {
  const busy = hours >= CREW_CAPACITY_HOURS * BUSY_SHARE;
  return chip(`${String(hours)} of ${String(CREW_CAPACITY_HOURS)} h`, busy ? "warning-light" : "outline");
}

/**
 * The key figures, from the API over the crews as they are now: the hours and double bookings the dataset sums, and
 * the busiest day, the largest of the day loads.
 */
export function scheduleKpis(
  kpis: readonly ShowcaseKpi[],
  figures: ReadonlyMap<string, number>,
  loads: ReadonlyMap<string, number>,
): ShowcaseKpi[] {
  const peak = Math.max(0, ...JOB_SCHEDULE_DAYS.map((day: string): number => dailyLoad(loads, day)));
  return kpisFromFigures(kpis, figures).map((kpi: ShowcaseKpi): ShowcaseKpi =>
    kpi.id === "peakLoad" ? { ...kpi, value: { ...kpi.value, current: peak } } : kpi,
  );
}

/** One chip, in its variant. */
function chip(label: string, variant: BadgeVariant): CellChip {
  return { label, variant };
}

/** A day's chips: a double booking first, so it is always seen, then the jobs' hours, then the marks. */
export function dayChips(line: ScheduleLine, day: string): CellChip[] {
  const cell = dayOf(line, day);
  return [
    ...(cell.doubleBooked ? [chip("Double booked", "destructive-light")] : []),
    ...cell.jobs.map((job): CellChip => chip(`${String(job.hours)} h ${job.site}`, "secondary")),
    ...(cell.delivery ? [chip("Delivery", "info-light")] : []),
    ...(cell.inspection ? [chip("Inspection", "primary-light")] : []),
  ];
}

/** A day's header: its weekday and date, in the showcase's locale. */
const DAY_HEADER = new Intl.DateTimeFormat(SHOWCASE_LOCALE, {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

/** A day's header text, such as "Mon, 30 Nov". */
export function dayHeader(day: string): string {
  return DAY_HEADER.format(new Date(`${day}T00:00:00Z`));
}

/** A day's header: its date, and the day's load across the crews. */
function DayHeader({ day }: { readonly day: string }): React.JSX.Element {
  const { label, variant } = loadChip(dailyLoad(React.use(DailyLoads), day));
  return (
    <span className="flex flex-col items-start gap-1 leading-tight">
      <span>{dayHeader(day)}</span>
      <Badge variant={variant} className="font-normal tabular-nums">
        <span className="sr-only">, load </span>
        {label}
      </Badge>
    </span>
  );
}

/** The lost days' total as a chip: standing out when any day was lost, a dash until the API has summed them. */
export function lostDaysChip(total: number | null): CellChip {
  if (total === null) return chip("– in all", "outline");
  return chip(`${String(total)} in all`, total > 0 ? "warning-light" : "outline");
}

/** The Lost days header: its name, and every crew's lost days as the API summed them. */
function LostDaysHeader(): React.JSX.Element {
  const { label, variant } = lostDaysChip(lostDaysTotal(React.use(DailyLoads)));
  return (
    <span className="flex flex-col items-end gap-1 leading-tight">
      <span>Lost days</span>
      <Badge variant={variant} className="font-normal tabular-nums">
        <span className="sr-only">, all crews </span>
        {label}
      </Badge>
    </span>
  );
}

/** A day's column: its hours as the value, its chips as the cell, the day's load in its header. */
function dayColumn(day: string): DataTableColumnDef<ScheduleLine> {
  return {
    id: `day-${day}`,
    accessorFn: (line: ScheduleLine): number => dayOf(line, day).hours,
    header: (): React.JSX.Element => <DayHeader day={day} />,
    size: 200,
    enableSorting: false,
    cell: analyticsCell(
      cellRenderer<ScheduleLine, "chips">("chips", {
        chips: (line: ScheduleLine): readonly CellChip[] => dayChips(line, day),
        maxVisible: 2,
      }),
    ),
    meta: { label: dayHeader(day) },
  };
}

/** The day columns in weeks of five, each week under the date it starts. */
export const WEEK_COLUMNS: readonly DataTableColumnDef<ScheduleLine>[] = Array.from(
  { length: Math.ceil(JOB_SCHEDULE_DAYS.length / DAYS_PER_WEEK) },
  (_, week): DataTableColumnDef<ScheduleLine> => {
    const days = JOB_SCHEDULE_DAYS.slice(week * DAYS_PER_WEEK, (week + 1) * DAYS_PER_WEEK);
    return {
      id: `week-${String(week + 1)}`,
      header: `Week ${String(week + 1)}`,
      columns: days.map(dayColumn),
    };
  },
);

/** The board's columns: who the crew is, pinned at the start; the four weeks; the hours, pinned at the end. */
export const SCHEDULE_COLUMNS: readonly DataTableColumnDef<ScheduleLine>[] = [
  {
    accessorKey: "crew",
    header: "Crew",
    size: 112,
    meta: { label: "Crew" },
  },
  {
    accessorKey: "lead",
    header: "Lead",
    size: 184,
    cell: analyticsCell(cellRenderer<ScheduleLine, "avatar">("avatar", {})),
    meta: { label: "Lead" },
  },
  {
    accessorKey: "trade",
    header: "Trade",
    size: 120,
    cell: analyticsCell(cellRenderer<ScheduleLine, "badge">("badge", { variant: "outline" })),
    meta: { label: "Trade" },
  },
  ...WEEK_COLUMNS,
  {
    accessorKey: "doubleBookings",
    header: "Double bookings",
    size: 136,
    cell: analyticsCell(cellRenderer<ScheduleLine, "number">("number", {})),
    meta: { label: "Double bookings", align: "end" },
  },
  {
    accessorKey: "lostDays",
    header: (): React.JSX.Element => <LostDaysHeader />,
    size: 104,
    cell: analyticsCell(cellRenderer<ScheduleLine, "number">("number", {})),
    meta: { label: "Lost days", align: "end" },
  },
  {
    accessorKey: "totalHours",
    header: "Hours",
    size: 96,
    cell: analyticsCell(cellRenderer<ScheduleLine, "number">("number", {})),
    meta: { label: "Total hours", align: "end" },
  },
];

/** A line's id. */
export function lineId(line: ScheduleLine): string {
  return line.id;
}

/** The matrix preset: the pins, the row and column windows, and the grid's keys. */
const FEATURES: readonly DataTableFeature[] = matrixPreset();

/** Opens with who the crew is frozen at the start and their hours at the end. */
const INITIAL_STATE: Partial<GridState> = {
  columnPinning: { start: ["crew", "lead", "trade"], end: ["totalHours"] },
};

/** The band of key figures, worked out by the API over the crews. */
function ScheduleKpiBand({ loads }: { readonly loads: ReadonlyMap<string, number> }): React.JSX.Element {
  const kpis = showcaseKpisOf(useShowcaseDatasetMeta(JOB_SCHEDULE_DATASET).kpis);
  const figures = useShowcaseDatasetFigures(JOB_SCHEDULE_DATASET, kpiFigures(kpis));
  return <ScenarioKpiBand kpis={scheduleKpis(kpis, figures, loads)} label="Job schedule key figures" />;
}

/** The four-week board under its three key figures: booked hours, double bookings and the busiest day. */
export function DataTableScenario22Example(): React.JSX.Element {
  const source = useShowcaseDatasetSource(JOB_SCHEDULE_DATASET, JobScheduleRowSchema);
  const loads = useDailyLoads();
  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      <ScheduleKpiBand loads={loads} />
      <DailyLoads value={loads}>
        <DataTable
          source={source}
          columns={SCHEDULE_COLUMNS}
          getRowId={lineId}
          features={FEATURES}
          initialState={INITIAL_STATE}
          aria-label="Job schedule"
        />
      </DailyLoads>
    </div>
  );
}
