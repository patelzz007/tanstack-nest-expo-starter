import { utcEpochMs } from "@repo/ui-kit-logic";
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
  type GridColumnFilterEditor,
  type GridState,
} from "@repo/ui/components/data-table";
import {
  cellRenderer,
  DateCell,
  type CellRendererSpec,
  type DateCellConfig,
} from "@repo/ui/components/data-table-cells/data-table-cells";
import type * as React from "react";
import { z } from "zod";

import { DataTableFrame } from "./data-table-frame";

/** A log line's level: one source for the type and its values. */
const logLevelSchema = z.enum(["error", "warn", "info", "debug"]);
type LogLevel = z.output<typeof logLevelSchema>;

const LEVEL_NAMES: Readonly<Record<LogLevel, string>> = { error: "Error", warn: "Warning", info: "Info", debug: "Debug" };

/** One log line. */
interface LogEntry {
  readonly id: string;
  readonly atEpochMs: number;
  readonly level: LogLevel;
  readonly service: string;
  readonly message: string;
  readonly requestId: string;
  readonly durationMs: number;
}

const SERVICES: readonly string[] = ["api", "worker", "web", "payments"];
const LEVELS: readonly LogLevel[] = ["info", "info", "debug", "warn", "info", "error"];
const MESSAGES: readonly string[] = [
  "GET /v1/orders 200",
  "Job sync-inventory finished",
  "Cache miss for tenant settings",
  "Slow query on audit_log (812 ms)",
  "POST /v1/checkout 201",
  "Payment provider timed out",
];

const YEAR = 2026;
const MONTH = 11;
const FIRST_DAY = 12;
const LOG_COUNT = 36;
/** Sample spacing: a line every 4 hours 10 minutes, so the lines spread over about a week. */
const MINUTES_BETWEEN_LINES = 250;
const MS_PER_MINUTE = 60_000;
const BASE_DURATION_MS = 12;
const DURATION_STEP_MS = 37;
const DURATION_SPREAD_MS = 400;
const REQUEST_ID_RADIX = 16;
const REQUEST_ID_SEED = 0xa3f1;
const REQUEST_ID_STEP = 7919;

const START_EPOCH_MS = utcEpochMs(YEAR, MONTH, FIRST_DAY);

/** Picks the item at `index`, wrapping round the list. */
export function cycle<TItem>(items: readonly TItem[], index: number, fallback: TItem): TItem {
  return items.at(index % items.length) ?? fallback;
}

export const LOGS: readonly LogEntry[] = Array.from({ length: LOG_COUNT }, (_line, index): LogEntry => ({
  id: `log-${String(index + 1)}`,
  atEpochMs: START_EPOCH_MS + index * MINUTES_BETWEEN_LINES * MS_PER_MINUTE,
  level: cycle(LEVELS, index, "info"),
  service: cycle(SERVICES, index, "api"),
  message: cycle(MESSAGES, index, ""),
  requestId: `req_${(REQUEST_ID_SEED + index * REQUEST_ID_STEP).toString(REQUEST_ID_RADIX)}`,
  durationMs: BASE_DURATION_MS + ((index * DURATION_STEP_MS) % DURATION_SPREAD_MS),
}));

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

/** The lines by id, for the side sheet, which sees a row by its id. A `Map`, so no id reaches a prototype. */
const LOG_BY_ID: ReadonlyMap<string, LogEntry> = new Map(LOGS.map((entry): [string, LogEntry] => [entry.id, entry]));

/** The sheet's heading for a log line. */
export function logPanelTitle(entry: LogEntry): string {
  return `${entry.service} · ${entry.level}`;
}

/** The sheet's heading for the line with this id, or the id for a line the recipe does not know. */
export function logSheetTitle(rowId: string): string {
  const entry = LOG_BY_ID.get(rowId);
  return entry === undefined ? rowId : logPanelTitle(entry);
}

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

/** The sheet's content for the line with this id; nothing for a line the recipe does not know. */
export function logSheetContent(rowId: string): React.ReactNode {
  const entry = LOG_BY_ID.get(rowId);
  return entry === undefined ? null : <LogPanel entry={entry} />;
}

/**
 * Search, filters with each level's and service's live count of matching lines, sorting, pages and the side sheet. At
 * module scope: the table reads its feature list once.
 */
const FEATURES = [
  globalSearch(),
  filtering({ columns: FILTER_COLUMNS }),
  faceting({ columns: ["level", "service"] }),
  sorting(),
  pagination({ pageSizes: [10, 25, 50] }),
  sideSheet({
    render: (row): React.ReactNode => logSheetContent(row.id),
    title: (row): string => logSheetTitle(row.id),
    rowLabel: (row): string => logSheetTitle(row.id),
  }),
];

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
  return (
    <DataTableFrame title="Logs" description="A week of lines from four services, the newest first.">
      <DataTable
        data={LOGS}
        columns={COLUMNS}
        getRowId={getLogId}
        aria-label="Logs"
        features={FEATURES}
        initialState={INITIAL_STATE}
      />
    </DataTableFrame>
  );
}
