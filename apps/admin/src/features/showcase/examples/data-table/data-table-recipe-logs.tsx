import { type LogEntryRow, LogEntryRowSchema, type LogLevel, LogLevelSchema } from "@repo/contracts/showcase";
import type { BadgeVariant } from "@repo/ui/components/badge";
import {
  analyticsCell,
  DataTable,
  faceting,
  filtering,
  globalSearch,
  pagination,
  sideSheet,
  sorting,
  type DataTableColumnDef,
  type DataTableFeature,
  type FacetingOptions,
  type GridColumnFilterEditor,
  type GridState,
  type GridRowLabel,
  type GridRowRender,
} from "@repo/ui/components/data-table";
import {
  cellRenderer,
  DateCell,
  type CellRendererSpec,
  type DateCellConfig,
} from "@repo/ui/components/data-table-cells/data-table-cells";
import * as React from "react";

import { useShowcaseDatasetFacets, useShowcaseDatasetSource } from "@/features/showcase/application/showcase-dataset-source";

import { DataTableFrame } from "./data-table-frame";

const logLevelSchema = LogLevelSchema;

const LEVEL_NAMES: Readonly<Record<LogLevel, string>> = { error: "Error", warn: "Warning", info: "Info", debug: "Debug" };

/** One log line: the API's `service-logs` dataset, a week of lines from four services. */
type LogEntry = LogEntryRow;

/** The API's dataset of the log lines. Its search reads the message and the request id only. */
const LOGS_DATASET = "service-logs";

/** The services that write the lines, for the service filter. */
const SERVICES: readonly string[] = ["api", "worker", "web", "payments"];

/** Each level's badge: errors and warnings stand out, debug lines recede. */
const LEVEL_BADGE: Readonly<Record<LogLevel, BadgeVariant>> = {
  error: "destructive-light",
  warn: "warning-light",
  info: "info-light",
  debug: "secondary",
};

/** A level as a badge, in its own words. */
const LEVEL: CellRendererSpec<LogEntry> = cellRenderer<LogEntry, "badge">("badge", {
  variantFor: (entry: LogEntry): BadgeVariant => LEVEL_BADGE[entry.level],
  labelFor: (entry: LogEntry): string => LEVEL_NAMES[entry.level],
});

/** When a line was written, in the viewer's own zone (the platform's while the page hydrates). */
const TIME: CellRendererSpec<LogEntry> = cellRenderer<LogEntry, "date">("date", { style: "dateTime" });

/** A value as code: the services, messages and request ids are what a reader copies into a search. */
function Code({ children, muted = false }: { readonly children: string; readonly muted?: boolean }): React.JSX.Element {
  return <span className={muted ? "font-mono text-xs text-muted-foreground" : "font-mono text-xs"}>{children}</span>;
}

/** A line's id. */
function getLogId(entry: LogEntry): string {
  return entry.id;
}

const COLUMNS: readonly DataTableColumnDef<LogEntry>[] = [
  { accessorKey: "atEpochMs", header: "Time", size: 170, enableGlobalFilter: false, cell: analyticsCell(TIME) },
  { accessorKey: "level", header: "Level", size: 100, enableGlobalFilter: false, cell: analyticsCell(LEVEL) },
  {
    accessorKey: "service",
    header: "Service",
    size: 110,
    enableGlobalFilter: false,
    cell: ({ row }): React.JSX.Element => <Code>{row.original.service}</Code>,
  },
  // The search reads the message and the request id.
  {
    accessorKey: "message",
    header: "Message",
    size: 320,
    cell: ({ row }): React.JSX.Element => <Code>{row.original.message}</Code>,
  },
  {
    accessorKey: "requestId",
    header: "Request",
    size: 130,
    cell: ({ row }): React.JSX.Element => <Code muted>{row.original.requestId}</Code>,
  },
];

/** The filters, in the toolbar's order: a span of days over the time (epoch ms, read in the viewer's zone), then levels and services. */
const FILTER_COLUMNS: Readonly<Record<string, GridColumnFilterEditor>> = {
  atEpochMs: { kind: "date-range", label: "Time" },
  level: {
    kind: "multi-select",
    label: "Level",
    options: logLevelSchema.options.map((level) => ({ value: level, label: LEVEL_NAMES[level] })),
  },
  service: {
    kind: "multi-select",
    label: "Service",
    options: SERVICES.map((service) => ({ value: service, label: service })),
  },
};

/** The sheet's heading for a log line. */
export function logPanelTitle(entry: LogEntry): string {
  return `${entry.service} · ${entry.level}`;
}

/** The sheet's heading for a drawn row: the side sheet is given any row type, so the row the API sent is read again, typed. */
const logSheetTitle: GridRowLabel = (row): string => logPanelTitle(LogEntryRowSchema.parse(row.original));

/** One line in full, for the side sheet. */
function LogPanel({ entry }: { readonly entry: LogEntry }): React.JSX.Element {
  return (
    <dl className="grid gap-4 text-sm">
      <div className="grid gap-1">
        <dt className="text-muted-foreground">Time</dt>
        <dd className="font-medium">
          <DateCell row={entry} value={entry.atEpochMs} config={PANEL_TIME} />
        </dd>
      </div>
      <div className="grid gap-1">
        <dt className="text-muted-foreground">Message</dt>
        <dd className="font-mono text-xs break-all">{entry.message}</dd>
      </div>
      <div className="grid gap-1">
        <dt className="text-muted-foreground">Request</dt>
        <dd className="font-mono text-xs">{entry.requestId}</dd>
      </div>
      <div className="grid gap-1">
        <dt className="text-muted-foreground">Duration</dt>
        <dd className="font-medium tabular-nums">{entry.durationMs} ms</dd>
      </div>
    </dl>
  );
}

/** The time in the sheet, to the second. */
const PANEL_TIME: DateCellConfig = { style: "timeWithSeconds" };

/** The sheet's content for a drawn row: the line in full. */
const logSheetContent: GridRowRender = (row): React.JSX.Element => <LogPanel entry={LogEntryRowSchema.parse(row.original)} />;

/**
 * Search, filters with each level's and service's live count of matching lines (counted by `facets`, the API),
 * sorting, pages and the side sheet. Made once per facet port: the table reads its feature list once.
 */
function featuresWith(facets: FacetingOptions): readonly DataTableFeature[] {
  return [
    globalSearch(),
    filtering({ columns: FILTER_COLUMNS }),
    faceting(facets),
    sorting(),
    pagination({ pageSizes: [10, 25, 50] }),
    sideSheet({
      render: logSheetContent,
      title: logSheetTitle,
      rowLabel: logSheetTitle,
    }),
  ];
}

/** Compact rows, the newest line first, ten a page. */
const INITIAL_STATE: Partial<GridState> = {
  density: "compact",
  sorting: [{ id: "atEpochMs", desc: true }],
  pagination: { kind: "offset", pageIndex: 0, pageSize: 10 },
};

/**
 * Recipe: a log viewer. A time range (a date-range filter), level and service (multi-select filters) and a search
 * over the message and the request narrow the lines; each line opens in full in a side sheet.
 */
export function DataTableRecipeLogs(): React.JSX.Element {
  const source = useShowcaseDatasetSource(LOGS_DATASET, LogEntryRowSchema);
  const facets = useShowcaseDatasetFacets(LOGS_DATASET);
  // The counts come from the API, over every line the filters and the search match, not the page in view.
  const features = React.useMemo(
    (): readonly DataTableFeature[] => featuresWith({ columns: ["level", "service"], port: facets }),
    [facets],
  );
  return (
    <DataTableFrame title="Logs" description="A week of lines from four services, the newest first.">
      <DataTable
        source={source}
        columns={COLUMNS}
        getRowId={getLogId}
        aria-label="Logs"
        features={features}
        initialState={INITIAL_STATE}
      />
    </DataTableFrame>
  );
}
