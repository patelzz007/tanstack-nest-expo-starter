// Advanced scenario 22, Job Schedule (#51, PRESETS.md): eight crews against four weeks of workdays. Each day cell holds
// the crew's jobs as hour chips ("6 h Bangsar Terrace"), with Delivery and Inspection marks and a "Double booked" chip
// when two jobs run past the eight-hour day. The last row is the daily load, every crew's hours summed per day against
// the crews' capacity. `matrixPreset()` pins the crew at the start and the hours at the end, windows the 20 day columns
// and the rows, and makes the table a grid.
//
// PRESETS.md also lists `editing()` (move a job), `history()` and a slide to make up lost days. DataTable has no cell
// editing or undo yet, so this board reads the schedule only; the lost days are shown as a figure per crew.

import {
  dailyLoadOf,
  JOB_CREW_COUNT,
  JOB_DAY_HOURS,
  JOB_SCHEDULE_DAYS,
  type JobScheduleDay,
  type JobScheduleRow,
  JobScheduleRowSchema,
} from "@repo/contracts/showcase";
import type { BadgeVariant } from "@repo/ui/components/badge";
import {
  analyticsCell,
  DataTable,
  matrixPreset,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridState,
} from "@repo/ui/components/data-table";
import { cellRenderer, DataTableCell, type CellChip } from "@repo/ui/components/data-table-cells/data-table-cells";
import { useMemo } from "react";
import type * as React from "react";

import {
  useShowcaseDatasetMeta,
  useShowcaseDatasetRowsForAnalytics,
} from "@/features/showcase/application/showcase-dataset-source";
import { showcaseKpisOf } from "@/features/showcase/utils/showcase-presentation";

import { SHOWCASE_LOCALE, ScenarioKpiBand } from "./data-table-scenario-kit-16-30";

/** One line of the board: a crew, or the daily load under them. */
export interface ScheduleLine extends JobScheduleRow {
  readonly kind: "crew" | "load";
}

/** The dataset the scenario reads: the eight crews, on the API. */
export const JOB_SCHEDULE_DATASET = "job-schedule";

/** The id of the daily load line. */
export const DAILY_LOAD_ID = "daily-load";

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

/** The daily load as a line of its own: each day's hours across the crews, and the crews' totals. */
export function dailyLoadLine(crews: readonly JobScheduleRow[]): ScheduleLine {
  const load = dailyLoadOf(crews);
  return {
    kind: "load",
    id: DAILY_LOAD_ID,
    crew: "Daily load",
    lead: "All crews",
    trade: "",
    days: Object.fromEntries(Object.entries(load).map(([day, hours]): [string, JobScheduleDay] => [day, { ...FREE_DAY, hours }])),
    totalHours: crews.reduce((sum, crew): number => sum + crew.totalHours, 0),
    doubleBookings: crews.reduce((sum, crew): number => sum + crew.doubleBookings, 0),
    lostDays: crews.reduce((sum, crew): number => sum + crew.lostDays, 0),
  };
}

/** The board's lines: every crew, then the daily load. */
export function scheduleLines(crews: readonly JobScheduleRow[]): readonly ScheduleLine[] {
  return [...crews.map((crew): ScheduleLine => ({ ...crew, kind: "crew" })), dailyLoadLine(crews)];
}

/** One chip, in its variant. */
function chip(label: string, variant: BadgeVariant): CellChip {
  return { label, variant };
}

/** A day's chips: a double booking first, so it is always seen, then the jobs' hours, then the marks. */
export function dayChips(line: ScheduleLine, day: string): CellChip[] {
  const cell = dayOf(line, day);
  if (line.kind === "load") {
    const busy = cell.hours >= CREW_CAPACITY_HOURS * BUSY_SHARE;
    return [chip(`${String(cell.hours)} of ${String(CREW_CAPACITY_HOURS)} h`, busy ? "warning-light" : "outline")];
  }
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

/** A day's column: its hours as the value, its chips as the cell. */
function dayColumn(day: string): DataTableColumnDef<ScheduleLine> {
  return {
    id: `day-${day}`,
    accessorFn: (line: ScheduleLine): number => dayOf(line, day).hours,
    header: dayHeader(day),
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

/** The crew's lead: an avatar for a crew, plain words for the daily load. */
function LeadCell({ line }: { readonly line: ScheduleLine }): React.JSX.Element {
  if (line.kind === "load") return <span className="text-sm text-muted-foreground">{line.lead}</span>;
  return <DataTableCell<ScheduleLine> row={line} value={line.lead} spec={cellRenderer<ScheduleLine, "avatar">("avatar", {})} />;
}

/** The crew's trade as a badge; the daily load has none. */
function TradeCell({ line }: { readonly line: ScheduleLine }): React.JSX.Element | null {
  if (line.kind === "load") return null;
  return (
    <DataTableCell<ScheduleLine>
      row={line}
      value={line.trade}
      spec={cellRenderer<ScheduleLine, "badge">("badge", { variant: "outline" })}
    />
  );
}

/** The board's columns: who the crew is, pinned at the start; the four weeks; the hours, pinned at the end. */
export const SCHEDULE_COLUMNS: readonly DataTableColumnDef<ScheduleLine>[] = [
  {
    accessorKey: "crew",
    header: "Crew",
    size: 112,
    cell: ({ row }): React.JSX.Element => (
      <span className={row.original.kind === "load" ? "text-sm font-medium" : "text-sm"}>{row.original.crew}</span>
    ),
    meta: { label: "Crew" },
  },
  {
    accessorKey: "lead",
    header: "Lead",
    size: 184,
    cell: ({ row }): React.JSX.Element => <LeadCell line={row.original} />,
    meta: { label: "Lead" },
  },
  {
    accessorKey: "trade",
    header: "Trade",
    size: 120,
    cell: ({ row }): React.JSX.Element | null => <TradeCell line={row.original} />,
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
    header: "Lost days",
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

/** The four-week board under its three key figures: booked hours, double bookings and the busiest day. */
export function DataTableScenario22Example(): React.JSX.Element {
  // analytics: wired by the analytics track. The daily load line's totals still run in the browser, over every row, until the
  // analytics track gives this table a server port.
  const rows = useShowcaseDatasetRowsForAnalytics(JOB_SCHEDULE_DATASET, JobScheduleRowSchema);
  const lines = useMemo((): readonly ScheduleLine[] => scheduleLines(rows), [rows]);
  const kpis = showcaseKpisOf(useShowcaseDatasetMeta(JOB_SCHEDULE_DATASET).kpis);
  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      <ScenarioKpiBand kpis={kpis} label="Job schedule key figures" />
      <DataTable
        data={lines}
        columns={SCHEDULE_COLUMNS}
        getRowId={lineId}
        features={FEATURES}
        initialState={INITIAL_STATE}
        aria-label="Job schedule"
      />
    </div>
  );
}
