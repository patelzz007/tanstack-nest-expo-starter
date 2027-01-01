// Extra scenario E7, Audit log (PRESETS.md): 100,000 events, newest first, read from a pretend server through the
// table's read port one cursor page at a time (infinite loading) and drawn in a virtualised window. The server filters
// by a range of days, by actor and by result, and sorts. Each event's time is written to the millisecond in the viewer's
// zone, because an audit trail orders events that happen within the same second. "Export" writes every event the
// filters match as CSV or JSON, not only the pages loaded: the pretend server finds them again with the same filter
// and sort, and writes the file itself.

import type { GridPage, GridQuery } from "@repo/contracts";
import {
  createGridFieldCatalog,
  createMemoryGridWarnings,
  formatInstantValue,
  formatResultText,
  gridErr,
  instantToIsoString,
  matchGridRows,
  paginateGridRows,
  type ExportColumnDefinition,
  type GridFieldCatalog,
  type GridLoadError,
  type GridResult,
} from "@repo/ui-kit-logic";
import {
  analyticsCell,
  columnPinning,
  DataTable,
  filtering,
  infiniteScroll,
  sorting,
  virtualization,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridQueryPort,
} from "@repo/ui/components/data-table";
import { cellRenderer, useDataTableCellFormat } from "@repo/ui/components/data-table-cells/data-table-cells";
import * as React from "react";

import {
  AUDIT_LOG_SIZE,
  AUDIT_LOG_TEAM,
  auditLogDataset,
  type AuditEvent,
  type SampleKpi,
} from "@/features/showcase/sample-data/data-grid";

import { ExtraScenario, localServerExport } from "./data-table-extra-shared";
import { exportingTo, type ExampleExportProps } from "./data-table-scenario-parts";

/** A choice of a filter and of a field. */
interface AuditOption {
  readonly value: string;
  readonly label: string;
}

/** How long the pretend server takes to answer a page, in milliseconds. */
export const AUDIT_SERVER_LATENCY_MS = 150;
/** The events in one cursor page. */
export const AUDIT_PAGE_SIZE = 100;

/** The services that act on their own, as the log names them. */
export const AUDIT_SERVICES: readonly string[] = ["billing-worker", "nightly-sync", "report-scheduler", "import-runner"];

/** Every actor a filter can pick: the team by name, then the services. */
export const AUDIT_ACTORS: readonly AuditOption[] = [
  ...AUDIT_LOG_TEAM.map((person): AuditOption => ({ value: person.fullName, label: person.fullName })),
  ...AUDIT_SERVICES.map((service): AuditOption => ({ value: service, label: service })),
];

/** The results, with their words and tones. */
export const AUDIT_RESULTS: readonly {
  readonly value: AuditEvent["result"];
  readonly label: string;
  readonly tone: "success" | "warning" | "danger";
}[] = [
  { value: "success", label: "Success", tone: "success" },
  { value: "failure", label: "Failure", tone: "warning" },
  { value: "denied", label: "Denied", tone: "danger" },
];

/** How an action is written: its words and badge colour. */
interface AuditActionStyle {
  readonly label: string;
  readonly variant: "secondary" | "destructive-light" | "warning-light" | "info-light" | "focus-light";
}

/** Each action's words and badge colour: the ones that remove data, take it out or change access stand out. */
const AUDIT_ACTIONS: Readonly<Record<AuditEvent["action"], AuditActionStyle>> = {
  create: { label: "Create", variant: "secondary" },
  update: { label: "Update", variant: "secondary" },
  delete: { label: "Delete", variant: "destructive-light" },
  "sign-in": { label: "Sign in", variant: "info-light" },
  "sign-out": { label: "Sign out", variant: "info-light" },
  export: { label: "Export", variant: "warning-light" },
  "permission-change": { label: "Permission change", variant: "focus-light" },
};

/** The entity types, as a filter or a chip names them. */
const AUDIT_ENTITY_TYPES: readonly AuditOption[] = ["invoice", "customer", "order", "user", "role", "report"].map(
  (type): AuditOption => ({ value: type, label: type }),
);

/** The fields the pretend server filters and sorts by: the same ids as the columns. */
export const AUDIT_EVENT_CATALOG: GridFieldCatalog<AuditEvent> = createGridFieldCatalog<AuditEvent>(
  [
    { id: "at", kind: "instant", label: "When", read: (event): number => event.at },
    { id: "actor", kind: "enum", label: "Actor", read: (event): string => event.actor, options: AUDIT_ACTORS },
    {
      id: "actorKind",
      kind: "enum",
      label: "Kind",
      read: (event): string => event.actorKind,
      options: [
        { value: "user", label: "Person" },
        { value: "service", label: "Service" },
      ],
    },
    {
      id: "action",
      kind: "enum",
      label: "Action",
      read: (event): string => event.action,
      options: Object.entries(AUDIT_ACTIONS).map(([value, style]): AuditOption => ({ value, label: style.label })),
    },
    { id: "entityType", kind: "enum", label: "Entity", read: (event): string => event.entityType, options: AUDIT_ENTITY_TYPES },
    { id: "entityId", kind: "text", label: "Record", read: (event): string => event.entityId },
    {
      id: "result",
      kind: "enum",
      label: "Result",
      read: (event): string => event.result,
      options: AUDIT_RESULTS.map((result): AuditOption => ({ value: result.value, label: result.label })),
    },
    { id: "ipAddress", kind: "text", label: "IP address", read: (event): string => event.ipAddress },
  ],
  createMemoryGridWarnings(),
);

/** The events of a log of `size`, newest first. The example uses the whole log; tests use a smaller one. */
export function auditEventsOf(size: number): readonly AuditEvent[] {
  return auditLogDataset.rows({ size }).toArray();
}

/** The whole log, made the first time it is asked for (about 100,000 rows) and kept for the page's life. */
const FULL_LOG: { events: readonly AuditEvent[] | null } = { events: null };

/** The whole log, once. */
export function fullAuditLog(): readonly AuditEvent[] {
  FULL_LOG.events ??= auditEventsOf(AUDIT_LOG_SIZE);
  return FULL_LOG.events;
}

/** What the pretend server answers. */
type AuditAnswer = GridResult<GridPage<AuditEvent>, GridLoadError>;

/** The query without its page: two queries with the same key are pages of one result. */
function matchKeyOf(query: GridQuery): string {
  return JSON.stringify({ filter: query.filter, search: query.search, sorting: query.sorting });
}

/**
 * A read port over `events` that answers after `latencyMs`, as a server would. It filters and sorts the whole log once
 * per query and keeps that result, so the next cursor page is only a slice of it. A cancelled load answers `aborted`.
 */
export function auditLogPort(events: readonly AuditEvent[], latencyMs: number): GridQueryPort<AuditEvent> {
  const matched: { key: string | null; rows: readonly AuditEvent[] } = { key: null, rows: [] };
  /** The page `query` asks for, from the kept match when it is the same query. */
  const answer = (query: GridQuery): AuditAnswer => {
    const key = matchKeyOf(query);
    if (matched.key !== key) {
      const result = matchGridRows(events, query, AUDIT_EVENT_CATALOG);
      if (!result.ok) return result;
      matched.key = key;
      matched.rows = result.value;
    }
    return paginateGridRows(matched.rows, query.pagination);
  };
  return {
    capabilities: { sorting: true, filtering: true, search: false, grouping: false, totals: true },
    load: (query, { signal }): Promise<AuditAnswer> =>
      new Promise<AuditAnswer>((resolve): void => {
        const timer = setTimeout((): void => {
          resolve(answer(query));
        }, latencyMs);
        signal?.addEventListener("abort", (): void => {
          clearTimeout(timer);
          resolve(gridErr({ code: "aborted", message: "A newer query replaced this one" }));
        });
      }),
  };
}

/** The milliseconds of an instant, three digits. The same in every zone: no zone is offset by a part of a second. */
export function millisecondsOf(epochMs: number): string {
  return String(((epochMs % 1000) + 1000) % 1000).padStart(3, "0");
}

/**
 * A time with its seconds, and the milliseconds written after the seconds ("14:05:09.042"). The date pattern fields
 * stop at seconds, so the three digits are put in here; a 12-hour clock keeps its "pm" after them.
 */
export function withMilliseconds(timeWithSeconds: string, epochMs: number): string {
  const ms = millisecondsOf(epochMs);
  const seconds = /\d{1,2}:\d{2}:\d{2}/u;
  return seconds.test(timeWithSeconds)
    ? timeWithSeconds.replace(seconds, (clock): string => `${clock}.${ms}`)
    : `${timeWithSeconds}.${ms}`;
}

/** An event's instant: the date and the time to the millisecond, on the viewer's wall clock. */
export function AuditInstant({ epochMs }: { readonly epochMs: number }): React.JSX.Element {
  const { region } = useDataTableCellFormat();
  const iso = instantToIsoString(epochMs);
  const date = formatResultText(formatInstantValue(epochMs, "date", region), iso);
  const time = withMilliseconds(formatResultText(formatInstantValue(epochMs, "timeWithSeconds", region), ""), epochMs);
  return (
    <time
      data-slot="cell-date"
      data-time-zone={region.timeZone}
      dateTime={iso}
      title={`${date}, ${time} (${region.timeZone})`}
      className="text-sm whitespace-nowrap tabular-nums"
    >
      {date}, {time}
    </time>
  );
}

const COLUMNS: readonly DataTableColumnDef<AuditEvent>[] = [
  {
    accessorKey: "at",
    header: "When",
    size: 220,
    cell: ({ row }): React.JSX.Element => <AuditInstant epochMs={row.original.at} />,
  },
  {
    accessorKey: "actor",
    header: "Actor",
    size: 240,
    cell: analyticsCell(
      cellRenderer<AuditEvent, "avatar">("avatar", {
        showName: true,
        descriptionFor: (event): string => event.actorEmail ?? "Service account",
      }),
    ),
  },
  {
    accessorKey: "actorKind",
    header: "Kind",
    enableSorting: false,
    cell: analyticsCell(
      cellRenderer<AuditEvent, "badge">("badge", {
        variant: "outline",
        labelFor: (event): string => (event.actorKind === "user" ? "Person" : "Service"),
      }),
    ),
  },
  {
    accessorKey: "action",
    header: "Action",
    cell: analyticsCell(
      cellRenderer<AuditEvent, "badge">("badge", {
        variantFor: (event) => AUDIT_ACTIONS[event.action].variant,
        labelFor: (event): string => AUDIT_ACTIONS[event.action].label,
      }),
    ),
  },
  { accessorKey: "entityType", header: "Entity" },
  { accessorKey: "entityId", header: "Record", enableSorting: false },
  {
    accessorKey: "result",
    header: "Result",
    cell: analyticsCell(cellRenderer<AuditEvent, "status">("status", { options: AUDIT_RESULTS })),
  },
  {
    accessorKey: "ipAddress",
    header: "IP address",
    enableSorting: false,
    cell: analyticsCell(cellRenderer<AuditEvent, "text">("text", { copyable: true })),
  },
];

/** How the pretend server writes each column of an event: the time as a date, the rest as the table words them. */
export const AUDIT_EXPORT_COLUMNS: readonly ExportColumnDefinition<AuditEvent>[] = [
  { id: "at", header: "When", type: "date", value: (event) => event.at },
  { id: "actor", header: "Actor", value: (event) => event.actor },
  { id: "actorKind", header: "Kind", value: (event) => (event.actorKind === "user" ? "Person" : "Service") },
  { id: "action", header: "Action", value: (event) => AUDIT_ACTIONS[event.action].label },
  { id: "entityType", header: "Entity", value: (event) => event.entityType },
  { id: "entityId", header: "Record", value: (event) => event.entityId },
  { id: "result", header: "Result", value: (event) => event.result },
  { id: "ipAddress", header: "IP address", value: (event) => event.ipAddress },
];

/**
 * The log's features over `events`: the server's filters and sort, cursor pages in a window, and the export of every
 * matching event through the pretend server, saved to `exportSink` when one is given.
 */
function auditFeatures(events: readonly AuditEvent[], exportSink: ExampleExportProps["exportSink"]): readonly DataTableFeature[] {
  return [
    filtering({
      columns: {
        at: { kind: "date-range", label: "Days" },
        actor: { kind: "select", label: "Actor", options: AUDIT_ACTORS },
        result: {
          kind: "select",
          label: "Result",
          options: AUDIT_RESULTS.map((result): AuditOption => ({ value: result.value, label: result.label })),
        },
      },
    }),
    sorting(),
    columnPinning(),
    infiniteScroll(),
    virtualization({ height: 480 }),
    exportingTo(exportSink, {
      title: "Audit log",
      formats: ["csv", "json"],
      serverExport: localServerExport<AuditEvent>({
        rows: (): readonly AuditEvent[] => events,
        catalog: AUDIT_EVENT_CATALOG,
        columns: AUDIT_EXPORT_COLUMNS,
        rowId: (event): string => event.id,
        title: "Audit log",
      }),
    }),
  ];
}

/** The props of the audit log's table. */
export interface AuditLogTableProps extends ExampleExportProps {
  /** The events, newest first. */
  readonly events: readonly AuditEvent[];
  /** The figures of the whole log. */
  readonly kpis: readonly SampleKpi[];
}

/** The audit log over `events`: a read port made once, cursor pages, the time to the millisecond, and Export. */
export function AuditLogTable({ events, kpis, exportSink }: AuditLogTableProps): React.JSX.Element {
  const source = React.useMemo((): GridQueryPort<AuditEvent> => auditLogPort(events, AUDIT_SERVER_LATENCY_MS), [events]);
  const features = React.useMemo((): readonly DataTableFeature[] => auditFeatures(events, exportSink), [events, exportSink]);
  return (
    <ExtraScenario kpis={kpis} kpiLabel="Key figures of the whole log">
      <DataTable
        source={source}
        columns={COLUMNS}
        getRowId={(event): string => event.id}
        aria-label="Audit log"
        features={features}
        initialState={{
          pagination: { kind: "cursor", cursor: null, pageSize: AUDIT_PAGE_SIZE },
          sorting: [{ id: "at", desc: true }],
          columnPinning: { start: ["at"], end: [] },
        }}
      />
    </ExtraScenario>
  );
}

/** The whole log's figures, computed once. */
const FULL_KPIS: { kpis: readonly SampleKpi[] | null } = { kpis: null };

/** The figures of the whole log, once. */
export function fullAuditKpis(): readonly SampleKpi[] {
  FULL_KPIS.kpis ??= auditLogDataset.kpis(fullAuditLog());
  return FULL_KPIS.kpis;
}

/** Extra scenario E7: the 100,000-event audit log. */
export function DataTableExtraE07Example(): React.JSX.Element {
  return <AuditLogTable events={fullAuditLog()} kpis={fullAuditKpis()} />;
}
