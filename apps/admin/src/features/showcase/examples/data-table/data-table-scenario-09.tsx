// ReUI Advanced scenario 9, Service Visit Planner (PRESETS.md §9): 18 sites over a 21-day matrix of visit states.
// Days before the planner's today hold completed or missed visits; from today on, booked visits and "to book" markers.
// Coverage (done or booked ÷ due) is pinned beside the site and sorts riskiest first. Tick sites and "Book all" books
// every visit they still need, with Undo; a side sheet opens a site's plan and its visit history. The Export menu writes
// the plan as CSV, one line per site with a column per day.
//
// Everything runs on the API: it sorts and pages the sites (a day is a field of its own, so a day sorts too), sums the
// visits to book and missed for the band, and books and releases visits as domain commands that work each site's
// coverage and counts out again (`POST .../visits/book` and `.../release`). The browser never works out a figure.
//
// The plain path, through `matrixPreset()`: the matrix needs pinned site and coverage columns, a window over its 21
// day columns, a bounded height, selection and a side sheet, none of which the analytics view draws. The day tints
// come from the status renderer.

import type { GridMatch, GridSort, ShowcaseVisit, ShowcaseVisitsBooked } from "@repo/contracts";
import {
  SERVICE_VISIT_DAYS,
  SERVICE_VISIT_TODAY,
  serviceVisitField,
  type ServiceVisitRow,
  ServiceVisitRecordSchema,
  ServiceVisitRowSchema,
} from "@repo/contracts/showcase";
import { Button } from "@repo/ui/components/button";
import {
  analyticsCell,
  bulkActions,
  columnVisibility,
  DataTable,
  matrixPreset,
  rowSelection,
  SIDE_SHEET_COLUMN_ID,
  sideSheet,
  sorting,
  type BulkAction,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridBulkActionCommand,
  type GridCommandBase,
  type GridCommandPort,
  type GridRecordTarget,
  type GridState,
} from "@repo/ui/components/data-table";
import { cellRenderer, DateCell, StatusCell, type StatusCellOption } from "@repo/ui/components/data-table-cells/data-table-cells";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@repo/ui/components/tabs";
import * as React from "react";

import {
  type ShowcaseDatasetExport,
  type ShowcaseRowWrite,
  useShowcaseDatasetExport,
  useShowcaseDatasetFigures,
  useShowcaseDatasetMeta,
  useShowcaseDatasetSource,
  useShowcaseRowCommands,
} from "@/features/showcase/application/showcase-dataset-source";
import { useOrderedShowcaseSource } from "@/features/showcase/application/showcase-ordered-source";
import { type ShowcaseKpi, showcaseKpisOf } from "@/features/showcase/utils/showcase-presentation";

import { kpiFigures, kpisFromFigures } from "./data-table-scenario-kit-16-30";
import { exportingTo, ScenarioKpiBand, serverKpiBand, withRecord, type ExampleExportProps } from "./data-table-scenario-parts";

/** The dataset the scenario reads: the 18 sites, on the API. */
export const SERVICE_VISIT_DATASET = "service-visit-planner";

/** A day's visit state. */
export type VisitState = ServiceVisitRow["visits"][string];

/** The visit states and their tones; "none" is left out, so a day without a visit stays blank. */
const VISIT_STATES: readonly StatusCellOption[] = [
  { value: "completed", label: "Done", tone: "success" },
  { value: "missed", label: "Missed", tone: "danger" },
  { value: "booked", label: "Booked", tone: "info" },
  { value: "unbooked", label: "To book", tone: "warning" },
];

/** A day's header: "Mon 21", written for the calendar date alone, never shifted by a zone. */
const DAY_HEADER = new Intl.DateTimeFormat("en-MY", { weekday: "short", day: "numeric", timeZone: "UTC" });
/** A day's description: "Monday, 21 December 2026". */
const DAY_NAME = new Intl.DateTimeFormat("en-MY", { dateStyle: "full", timeZone: "UTC" });

/** A calendar date (`YYYY-MM-DD`) as a UTC instant, for the formats above. */
function dateOf(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

/** A day's header: "Mon 21", and "· today" on the planner's today. */
function dayHeader(day: string): string {
  return day === SERVICE_VISIT_TODAY ? `${DAY_HEADER.format(dateOf(day))} · today` : DAY_HEADER.format(dateOf(day));
}

/** The value of a day's column: the site's visit that day, or `null` for none. */
export function visitOf(day: string): (site: ServiceVisitRow) => VisitState | null {
  return (site: ServiceVisitRow): VisitState | null => visitOn(site, day);
}

/** A site's state on a day, or `null` for a day without a visit. */
export function visitOn(site: ServiceVisitRow, day: string): VisitState | null {
  const visit = site.visits[day];
  return visit === undefined || visit === "none" ? null : visit;
}

/**
 * The risk order the API sorts by: a sort by coverage breaks its ties by the visits still to book, then the visits
 * missed, the other way round, so a rising sort puts the riskiest site first. Any other sort is left as it is.
 */
export function riskSorting(sorts: readonly GridSort[]): readonly GridSort[] {
  return sorts.flatMap((sort: GridSort): readonly GridSort[] => {
    if (sort.field !== "coverage") return [sort];
    const direction = sort.direction === "asc" ? "desc" : "asc";
    return [sort, { field: "unbooked", direction, nulls: "last" }, { field: "missed", direction, nulls: "last" }];
  });
}

/** One column per day of the matrix, on the day's own field, today's header marked. */
const DAY_COLUMNS: readonly DataTableColumnDef<ServiceVisitRow>[] = SERVICE_VISIT_DAYS.map(
  (day): DataTableColumnDef<ServiceVisitRow> => ({
    id: serviceVisitField(day),
    accessorFn: visitOf(day),
    header: dayHeader(day),
    size: day === SERVICE_VISIT_TODAY ? 124 : 100,
    meta: { description: DAY_NAME.format(dateOf(day)) },
    cell: analyticsCell(cellRenderer<ServiceVisitRow, "status">("status", { options: VISIT_STATES })),
  }),
);

/** The columns: the site, where it is and who visits, coverage, then the days. */
const COLUMNS: readonly DataTableColumnDef<ServiceVisitRow>[] = [
  { accessorKey: "site", header: "Site", size: 220 },
  {
    accessorKey: "coverage",
    header: "Coverage",
    size: 144,
    sortDescFirst: false,
    meta: { align: "end", description: "Due visits done or booked; sorts riskiest first" },
    cell: analyticsCell(cellRenderer<ServiceVisitRow, "percentage">("percentage", { format: { maximumFractionDigits: 0 } })),
  },
  { accessorKey: "town", header: "Town", size: 140 },
  {
    accessorKey: "technician",
    header: "Technician",
    size: 190,
    cell: analyticsCell(cellRenderer<ServiceVisitRow, "avatar">("avatar", {})),
  },
  ...DAY_COLUMNS,
];

/** Site and coverage pinned at the start and the sheet's button at the end, riskiest first. */
const INITIAL_STATE: Partial<GridState> = {
  columnPinning: { start: ["site", "coverage"], end: [SIDE_SHEET_COLUMN_ID] },
  sorting: [{ id: "coverage", desc: false }],
};

/** The Undo notice's words for a booking. */
export function bookedNotice(visits: number): string {
  return visits === 1 ? "1 visit booked." : `${String(visits)} visits booked.`;
}

/** The Undo of the last booking: put the visits it booked back to book. */
export interface ReleaseVisitsCommand extends GridCommandBase<"release-visits"> {
  readonly visits: readonly ShowcaseVisit[];
}

/** What the plan's command port carries: "Book all", and its Undo. */
export type VisitCommand = GridBulkActionCommand | ReleaseVisitsCommand;

/** A bulk action's sites as the booking names them, or `null` for "all matching" without a count to check. */
export function bookingTarget(target: GridRecordTarget): Extract<ShowcaseRowWrite, { kind: "bookVisits" }>["target"] | null {
  if (target.kind === "rows") return { kind: "rows", rowIds: [...target.rowIds] };
  if (target.count === null) return null;
  const match: GridMatch = { filter: target.filter, search: target.search };
  return { kind: "all-matching", match, excludedRowIds: [...target.excludedRowIds], count: target.count };
}

/**
 * The writes of a command: "Book all" books on the API, which answers the visits it booked to `onBooked`; the Undo
 * releases them. `null` for a command the plan does not carry out.
 */
export function visitWrites(
  command: VisitCommand,
  onBooked: (booked: ShowcaseVisitsBooked) => void,
): readonly ShowcaseRowWrite[] | null {
  if (command.type === "release-visits") {
    return [{ kind: "releaseVisits", datasetId: SERVICE_VISIT_DATASET, visits: command.visits }];
  }
  const target = bookingTarget(command.target);
  return target === null ? null : [{ kind: "bookVisits", datasetId: SERVICE_VISIT_DATASET, target, onBooked }];
}

/** The one bulk action. */
const BULK_ACTIONS: readonly BulkAction[] = [{ id: "book-all", label: "Book all" }];

/** One due visit of a site: its day and its state. */
interface DueVisit {
  readonly day: string;
  readonly visit: VisitState;
}

/** A site's due visits in the window, in date order. */
function dueVisits(site: ServiceVisitRow): readonly DueVisit[] {
  return SERVICE_VISIT_DAYS.flatMap((day): DueVisit[] => {
    const visit = visitOn(site, day);
    return visit === null ? [] : [{ day, visit }];
  });
}

/** One visit: its date and its state. */
function VisitLine({
  site,
  day,
  visit,
}: {
  readonly site: ServiceVisitRow;
  readonly day: string;
  readonly visit: string;
}): React.JSX.Element {
  return (
    <li className="grid grid-cols-[10rem_1fr] items-center gap-2">
      <DateCell row={site} value={day} config={{ dateOnly: true, style: "fullDate" }} />
      <StatusCell row={site} value={visit} config={{ options: VISIT_STATES }} />
    </li>
  );
}

/** A site's two tabs: the plan from today, and the visits so far (the last three months', then the window's). */
export function SiteSheet({ site }: { readonly site: ServiceVisitRow }): React.JSX.Element {
  const due = dueVisits(site);
  const plan = due.filter(({ day }): boolean => day >= SERVICE_VISIT_TODAY);
  const past = [
    ...site.history.map(({ date, outcome }): DueVisit => ({ day: date, visit: outcome })),
    ...due.filter(({ day }): boolean => day < SERVICE_VISIT_TODAY),
  ];
  return (
    <Tabs defaultValue="plan" className="gap-4">
      <TabsList>
        <TabsTrigger value="plan">Plan</TabsTrigger>
        <TabsTrigger value="history">History</TabsTrigger>
      </TabsList>
      <TabsContent value="plan" className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">
          {site.town}, {site.state} · {site.technician} · {String(site.visitsDue)} visits due in the window
        </p>
        {plan.length === 0 ? (
          <p className="text-sm">No visits from today.</p>
        ) : (
          <ul className="flex flex-col gap-2 text-sm" aria-label="Visits from today">
            {plan.map(({ day, visit }): React.JSX.Element => (
              <VisitLine key={day} site={site} day={day} visit={visit} />
            ))}
          </ul>
        )}
      </TabsContent>
      <TabsContent value="history" className="flex flex-col gap-3">
        <ul className="flex flex-col gap-2 text-sm" aria-label="Visits so far">
          {past.map(({ day, visit }): React.JSX.Element => (
            <VisitLine key={day} site={site} day={day} visit={visit} />
          ))}
        </ul>
      </TabsContent>
    </Tabs>
  );
}

/** The columns the CSV writes, by field, with their headers: the site, its figures, and a column per day. */
const EXPORT_HEADERS: ReadonlyMap<string, string> = new Map([
  ["site", "Site"],
  ["coverage", "Coverage"],
  ["town", "Town"],
  ["technician", "Technician"],
  ...SERVICE_VISIT_DAYS.map((day: string): [string, string] => [serviceVisitField(day), dayHeader(day)]),
]);

/** The band of key figures: the visits to book and missed and the average coverage, worked out by the API over the matches. */
function VisitKpiBand({ kpis, match }: { readonly kpis: readonly ShowcaseKpi[]; readonly match: GridMatch }): React.JSX.Element {
  const figures = useShowcaseDatasetFigures(SERVICE_VISIT_DATASET, kpiFigures(kpis), match);
  return <ScenarioKpiBand label="Key figures of the visit plan" kpis={kpisFromFigures(kpis, figures)} />;
}

/** The features, built once: the table reads its list on the first render. */
function visitFeatures(
  kpis: readonly ShowcaseKpi[],
  port: GridCommandPort<VisitCommand>,
  exportSink: ExampleExportProps["exportSink"],
  serverExport: ShowcaseDatasetExport,
): readonly DataTableFeature[] {
  return [
    serverKpiBand((match: GridMatch): React.ReactNode => <VisitKpiBand kpis={kpis} match={match} />),
    sorting(),
    ...matrixPreset(),
    sideSheet({
      title: (row): string => row.getValue<string>("site"),
      rowLabel: (row): string => row.getValue<string>("site"),
      render: (row): React.ReactNode =>
        withRecord(ServiceVisitRecordSchema, row, (site: ServiceVisitRow): React.ReactNode => <SiteSheet site={site} />),
    }),
    columnVisibility(),
    rowSelection({ rowLabel: (row): string => row.getValue<string>("site") }),
    bulkActions({ port, actions: BULK_ACTIONS }),
    // TODO(#51 engine): cellSelection({ mode: "single" }) — a day popover with book, reschedule and mark-missed actions.
    // TODO(#51 engine): editing() — reschedule a visit on a calendar from its day cell.
    // TODO(#51 engine): history() — undo and redo across bookings and reschedules (the notice undoes the last booking).
    exportingTo(exportSink, { title: "Service visit plan", formats: ["csv"], serverExport, serverFormats: ["csv"] }),
  ];
}

/**
 * Scenario 9. Riskiest sites first; click Coverage to flip the order. Tick sites and press "Book all" to book every
 * visit they still need (Undo puts them back); the button at the end of a row opens the site's plan and history.
 * Export writes the plan as CSV.
 */
export function DataTableScenario09Example({ exportSink }: ExampleExportProps = {}): React.JSX.Element {
  const source = useOrderedShowcaseSource(useShowcaseDatasetSource(SERVICE_VISIT_DATASET, ServiceVisitRowSchema), riskSorting);
  const kpis = showcaseKpisOf(useShowcaseDatasetMeta(SERVICE_VISIT_DATASET).kpis);
  const serverExport = useShowcaseDatasetExport(SERVICE_VISIT_DATASET, EXPORT_HEADERS);
  const [lastBooking, setLastBooking] = React.useState<ShowcaseVisitsBooked | null>(null);
  const route = React.useCallback(
    (command: VisitCommand): readonly ShowcaseRowWrite[] | null => visitWrites(command, setLastBooking),
    [],
  );
  const port = useShowcaseRowCommands(route);
  const [features] = React.useState((): readonly DataTableFeature[] => visitFeatures(kpis, port, exportSink, serverExport));
  /** Releases a booking's visits on the API, and drops the notice. */
  const undo = (booking: ShowcaseVisitsBooked): void => {
    setLastBooking(null);
    void port.execute({ type: "release-visits", commandId: crypto.randomUUID(), visits: booking.visits }, {});
  };

  return (
    <div className="flex w-full flex-col gap-3">
      {lastBooking === null || lastBooking.visits.length === 0 ? null : (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 py-2 text-sm"
          data-slot="scenario-undo"
        >
          <span>{bookedNotice(lastBooking.visits.length)}</span>
          <Button variant="link" size="sm" onClick={(): void => undo(lastBooking)}>
            Undo
          </Button>
        </div>
      )}
      <DataTable
        source={source}
        columns={COLUMNS}
        getRowId={(site: ServiceVisitRow): string => site.id}
        aria-label="Service visit plan"
        features={features}
        initialState={INITIAL_STATE}
        maxHeight={520}
      />
    </div>
  );
}
