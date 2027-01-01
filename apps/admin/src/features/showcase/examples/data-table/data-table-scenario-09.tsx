// ReUI Advanced scenario 9, Service Visit Planner (PRESETS.md §9): 18 sites over a 21-day matrix of visit states.
// Days before the planner's today hold completed or missed visits; from today on, booked visits and "to book" markers.
// Coverage (done or booked ÷ due) is pinned beside the site and sorts riskiest first. Tick sites and "Book all" books
// every visit they still need, with Undo; a side sheet opens a site's plan and its visit history. The Export menu writes
// the plan as shown as CSV, one line per site with a column per day.
//
// The plain path, through `matrixPreset()`: the matrix needs pinned site and coverage columns, a window over its 21
// day columns, a bounded height, selection and a side sheet, none of which the analytics view draws. The day tints
// come from the status renderer, and the band of key figures is the example's own `scenarioKpiBand`.

import {
  SERVICE_VISIT_DAYS,
  SERVICE_VISIT_TODAY,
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
  type GridRecordTarget,
  type GridState,
} from "@repo/ui/components/data-table";
import { cellRenderer, DateCell, StatusCell, type StatusCellOption } from "@repo/ui/components/data-table-cells/data-table-cells";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@repo/ui/components/tabs";
import * as React from "react";

import {
  useShowcaseDatasetMeta,
  useShowcaseDatasetRowsForAnalytics,
} from "@/features/showcase/application/showcase-dataset-source";
import { type ShowcaseKpi, showcaseKpisOf } from "@/features/showcase/utils/showcase-presentation";

import { kpisOverRows } from "./data-table-scenario-kit-16-30";
import { exportingTo, localCommandPort, scenarioKpiBand, withRecord, type ExampleExportProps } from "./data-table-scenario-parts";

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

/** A site's state on a day, or `null` for a day without a visit. */
export function visitOn(site: ServiceVisitRow, day: string): VisitState | null {
  const visit = site.visits[day];
  return visit === undefined || visit === "none" ? null : visit;
}

/** How many of a site's visits are in a state. */
export function visitsIn(site: ServiceVisitRow, state: VisitState): number {
  return Object.values(site.visits).filter((visit): boolean => visit === state).length;
}

/**
 * The risk order: the lowest coverage first, then the most visits still to book, then the most missed. An ascending
 * sort by the coverage column reads it, so the riskiest site comes first.
 */
export function riskOrder(left: ServiceVisitRow, right: ServiceVisitRow): number {
  return (
    left.coverage - right.coverage ||
    visitsIn(right, "unbooked") - visitsIn(left, "unbooked") ||
    visitsIn(right, "missed") - visitsIn(left, "missed")
  );
}

/** One column per day of the matrix, today's header marked. */
const DAY_COLUMNS: readonly DataTableColumnDef<ServiceVisitRow>[] = SERVICE_VISIT_DAYS.map(
  (day): DataTableColumnDef<ServiceVisitRow> => ({
    id: `day-${day}`,
    accessorFn: (site: ServiceVisitRow): VisitState | null => visitOn(site, day),
    header: day === SERVICE_VISIT_TODAY ? `${DAY_HEADER.format(dateOf(day))} · today` : DAY_HEADER.format(dateOf(day)),
    size: day === SERVICE_VISIT_TODAY ? 124 : 100,
    enableSorting: false,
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
    sortFn: (rowA, rowB): number => riskOrder(rowA.original, rowB.original),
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

/** A site with every visit still to book booked, and its coverage worked out again. */
export function bookedSite(site: ServiceVisitRow): ServiceVisitRow {
  const visits = Object.fromEntries(
    Object.entries(site.visits).map(([day, visit]): [string, VisitState] => [day, visit === "unbooked" ? "booked" : visit]),
  );
  const covered = Object.values(visits).filter((visit): boolean => visit === "completed" || visit === "booked").length;
  return { ...site, visits, coverage: Math.round((covered / site.visitsDue) * 1000) / 10 };
}

/** The sites, and the sites as they stood before the last booking (so Undo can put them back). */
export interface VisitBoard {
  readonly sites: readonly ServiceVisitRow[];
  readonly lastBooking: { readonly before: readonly ServiceVisitRow[]; readonly visits: number } | null;
}

/** What "Book all", or Undo, does to the board. */
export type VisitChange = { readonly kind: "book"; readonly target: GridRecordTarget } | { readonly kind: "undo" };

/** Whether a site is in a bulk action's target. */
function inTarget(site: ServiceVisitRow, target: GridRecordTarget): boolean {
  return target.kind === "rows" ? target.rowIds.includes(site.id) : !target.excludedRowIds.includes(site.id);
}

/** The board after one change. */
export function visitBoardAfter(board: VisitBoard, change: VisitChange): VisitBoard {
  if (change.kind === "undo") {
    return board.lastBooking === null ? board : { sites: board.lastBooking.before, lastBooking: null };
  }
  const { target } = change;
  const visits = board.sites
    .filter((site): boolean => inTarget(site, target))
    .reduce((sum, site): number => sum + visitsIn(site, "unbooked"), 0);
  if (visits === 0) return board;
  return {
    sites: board.sites.map((site): ServiceVisitRow => (inTarget(site, target) ? bookedSite(site) : site)),
    lastBooking: { before: board.sites, visits },
  };
}

/** The Undo notice's words for a booking. */
export function bookedNotice(visits: number): string {
  return visits === 1 ? "1 visit booked." : `${String(visits)} visits booked.`;
}

/** The board the example opens on. */
export function firstBoard(rows: readonly ServiceVisitRow[]): VisitBoard {
  return { sites: rows, lastBooking: null };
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

/** The features, built once: the table reads its list on the first render. */
/** The figures with the unbooked and missed visits counted over `records`, so the band follows the search and a booking. */
export function countedFigures(figures: readonly ShowcaseKpi[], records: readonly ServiceVisitRow[]): ShowcaseKpi[] {
  const visits = records.flatMap((row: ServiceVisitRow): string[] => Object.values(row.visits));
  return figures.map((kpi: ShowcaseKpi): ShowcaseKpi => {
    if (kpi.id !== "unbooked" && kpi.id !== "missed") return kpi;
    const current = visits.filter((visit: string): boolean => visit === kpi.id).length;
    return { ...kpi, value: { ...kpi.value, current } };
  });
}

function visitFeatures(
  figures: readonly ShowcaseKpi[],
  dispatch: (change: VisitChange) => void,
  exportSink: ExampleExportProps["exportSink"],
): readonly DataTableFeature[] {
  const port = localCommandPort<GridBulkActionCommand>((command: GridBulkActionCommand): void =>
    dispatch({ kind: "book", target: command.target }),
  );
  return [
    scenarioKpiBand({
      label: "Key figures of the visit plan",
      schema: ServiceVisitRecordSchema,
      kpis: (records: readonly ServiceVisitRow[]): readonly ShowcaseKpi[] =>
        countedFigures(kpisOverRows(figures, records), records),
    }),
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
    // TODO(#51 follow-up): exporting() writes one line per table row, so the plan goes out one line per site with a
    // column per day; one line per site and day needs a row mapping the export does not take.
    exportingTo(exportSink, { title: "Service visit plan", formats: ["csv"] }),
  ];
}

/**
 * Scenario 9. Riskiest sites first; click Coverage to flip the order. Tick sites and press "Book all" to book every
 * visit they still need (Undo puts them back); the button at the end of a row opens the site's plan and history.
 * Export writes the plan shown as CSV.
 */
export function DataTableScenario09Example({ exportSink }: ExampleExportProps = {}): React.JSX.Element {
  // analytics: wired by the analytics track. The bookings (kept in the browser) and the key figures of the rows shown still run in the browser, over every row, until the
  // analytics track gives this table a server port.
  const rows = useShowcaseDatasetRowsForAnalytics(SERVICE_VISIT_DATASET, ServiceVisitRowSchema);
  const kpis = showcaseKpisOf(useShowcaseDatasetMeta(SERVICE_VISIT_DATASET).kpis);
  const [board, dispatch] = React.useReducer(visitBoardAfter, rows, firstBoard);
  const [features] = React.useState((): readonly DataTableFeature[] => visitFeatures(kpis, dispatch, exportSink));
  const { lastBooking } = board;

  return (
    <div className="flex w-full flex-col gap-3">
      {lastBooking === null ? null : (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 py-2 text-sm"
          data-slot="scenario-undo"
        >
          <span>{bookedNotice(lastBooking.visits)}</span>
          <Button variant="link" size="sm" onClick={(): void => dispatch({ kind: "undo" })}>
            Undo
          </Button>
        </div>
      )}
      <DataTable
        data={board.sites}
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
