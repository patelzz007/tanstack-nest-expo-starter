// Extra scenario E7, Audit log (PRESETS.md): 100,000 events, newest first, read from the API
// (`/showcase-datasets/audit-log`, #51) one cursor page at a time (infinite loading) and drawn in a virtualised window.
// The API filters by a range of days, by actor and by result, and sorts. Each event's time is written to the
// millisecond in the viewer's zone, because an audit trail orders events that happen within the same second. "Export"
// writes every event the filters match as CSV or JSON, not only the pages loaded: the events are read from the API
// again with the same filter and sort, a page at a time.

import { AUDIT_LOG_PEOPLE, AUDIT_LOG_SERVICES, type AuditEvent, AuditEventSchema } from "@repo/contracts/showcase";
import { formatInstantValue, formatResultText, instantToIsoString, type ExportColumnDefinition } from "@repo/ui-kit-logic";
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

import { useShowcaseDatasetSource } from "@/features/showcase/application/showcase-dataset-source";

import { ExtraScenario, sourceExport, useExtraKpis } from "./data-table-extra-shared";
import { exportingTo, type ExampleExportProps } from "./data-table-scenario-parts";

/** A choice of a filter and of a field. */
interface AuditOption {
  readonly value: string;
  readonly label: string;
}

/** The dataset the log reads: 100,000 events the API makes from a seed. */
export const AUDIT_DATASET = "audit-log";

/** The events in one cursor page. */
export const AUDIT_PAGE_SIZE = 100;

/** Every actor a filter can pick: the team by name, then the services. */
export const AUDIT_ACTORS: readonly AuditOption[] = [...AUDIT_LOG_PEOPLE, ...AUDIT_LOG_SERVICES].map((actor): AuditOption => ({
  value: actor,
  label: actor,
}));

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

/** How the export writes each column of an event: the time as a date, the rest as the table words them. */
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
 * The log's features over `source`: the API's filters and sort, cursor pages in a window, and the export of every
 * matching event read from the API, saved to `exportSink` when one is given.
 */
function auditFeatures(
  source: GridQueryPort<AuditEvent>,
  exportSink: ExampleExportProps["exportSink"],
): readonly DataTableFeature[] {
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
      serverExport: sourceExport<AuditEvent>({
        source,
        columns: AUDIT_EXPORT_COLUMNS,
        rowId: (event): string => event.id,
        title: "Audit log",
      }),
    }),
  ];
}

/** Extra scenario E7: the 100,000-event audit log, cursor pages from the API, the time to the millisecond, and Export. */
export function DataTableExtraE07Example({ exportSink }: ExampleExportProps = {}): React.JSX.Element {
  const source = useShowcaseDatasetSource(AUDIT_DATASET, AuditEventSchema);
  const kpis = useExtraKpis(AUDIT_DATASET);
  const features = React.useMemo((): readonly DataTableFeature[] => auditFeatures(source, exportSink), [source, exportSink]);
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
