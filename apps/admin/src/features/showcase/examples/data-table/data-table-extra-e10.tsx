// Extra scenario E10, Compliance tracker (PRESETS.md): controls in deadline order, the nearest first, each with the
// share of its evidence collected, a link to the evidence folder and an "Overdue" flag once its deadline has passed
// unfinished. A row's menu asks the owner for the missing evidence or marks the control reviewed today, and each row
// opens to its evidence. "Overdue (n)" narrows the list to the overdue controls in one press, and the filter builder
// takes rules over the framework, status, owner and the overdue flag. The controls, their count and each review come
// from the API (`/showcase-datasets/compliance-tracker`, #51); a request for evidence is noted on this page only.

import { type ComplianceControl, ComplianceControlSchema } from "@repo/contracts/showcase";
import {
  gridApplied,
  gridRejected,
  type GridCallOptions,
  type GridCommandPort,
  type GridCommandResult,
  type GridQuickFilter,
  type GridRowActionCommand,
} from "@repo/ui-kit-logic";
import {
  analyticsCell,
  DataTable,
  detailPanel,
  filterBuilder,
  mobileCards,
  quickFilters,
  recordsPreset,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridQueryPort,
} from "@repo/ui/components/data-table";
import {
  cellRenderer,
  DateCell,
  LinkCell,
  ProgressCell,
  type StatusCellOption,
} from "@repo/ui/components/data-table-cells/data-table-cells";
import { CalendarCheckIcon, MailIcon } from "lucide-react";
import * as React from "react";

import { useShowcaseDatasetFacets, useShowcaseDatasetSource } from "@/features/showcase/application/showcase-dataset-source";

import {
  countsOf,
  ExtraScenario,
  latestValue,
  sendPlanned,
  servedTargetRows,
  useExtraKpis,
  useFacetCounts,
  useRowChanges,
  type FacetCounts,
  type Latest,
  type PlannedChanges,
  type RowChangesCommand,
} from "./data-table-extra-shared";

/** The dataset the tracker reads. */
export const COMPLIANCE_DATASET = "compliance-tracker";

/** A control's id. */
function idOf(control: ComplianceControl): string {
  return control.id;
}

/** The controls whose owner has been asked, on this page, for the missing evidence. */
export type EvidenceRequests = ReadonlySet<string>;

/** Whether a control's owner can still be asked for evidence: it is not complete and has not been asked already. */
export function canRequestEvidence(requested: EvidenceRequests, control: ComplianceControl): boolean {
  return control.status !== "complete" && !requested.has(control.id);
}

/** What a row action does: a review sent to the API, an evidence request noted here, or why it cannot. */
export type ComplianceAction =
  | { readonly kind: "review"; readonly planned: PlannedChanges }
  | { readonly kind: "request"; readonly controlId: string }
  | { readonly kind: "refused"; readonly reason: string };

/**
 * What a row action on `control` (as the API holds it now, `undefined` when it has gone) does: "Mark reviewed" sets
 * its last review to `now`, whatever its version; "Request evidence" asks its owner once, while it is unfinished.
 */
export function complianceActionOf(
  control: ComplianceControl | undefined,
  command: GridRowActionCommand,
  requested: EvidenceRequests,
  now: number,
): ComplianceAction {
  if (control === undefined) return { kind: "refused", reason: "The control is no longer tracked." };
  if (command.actionId === "request-evidence") {
    return canRequestEvidence(requested, control)
      ? { kind: "request", controlId: control.id }
      : { kind: "refused", reason: "Its evidence is complete or already requested." };
  }
  if (command.actionId === "mark-reviewed") {
    const change = { datasetId: COMPLIANCE_DATASET, rowId: control.id, changes: { lastReviewedAt: now }, version: null };
    return { kind: "review", planned: { ok: true, changes: [change] } };
  }
  return { kind: "refused", reason: "The tracker has no such action." };
}

/** The statuses, with their words and tones. */
export const COMPLIANCE_STATUSES: readonly StatusCellOption[] = [
  { value: "not-started", label: "Not started", tone: "muted" },
  { value: "in-progress", label: "In progress", tone: "info" },
  { value: "complete", label: "Complete", tone: "success" },
];

/** The evidence bar's tone: complete is good news, overdue is bad, the rest are under way. */
export function evidenceTone(control: ComplianceControl): "success" | "danger" | "info" {
  if (control.status === "complete") {
    return "success";
  }
  return control.overdue ? "danger" : "info";
}

/** How much of a control's evidence is in, in words. */
export function evidenceText(control: ComplianceControl): string {
  return `${String(control.evidenceCount)} of ${String(control.evidenceRequired)} ${control.evidenceRequired === 1 ? "document" : "documents"}`;
}

const PROGRESS = { max: 100, format: { maximumFractionDigits: 0 } };

const COLUMNS: readonly DataTableColumnDef<ComplianceControl>[] = [
  { accessorKey: "id", header: "Control" },
  { accessorKey: "control", header: "Title", size: 240 },
  {
    accessorKey: "framework",
    header: "Framework",
    cell: analyticsCell(cellRenderer<ComplianceControl, "badge">("badge", { variant: "outline" })),
  },
  { accessorKey: "owner", header: "Owner", cell: analyticsCell(cellRenderer<ComplianceControl, "avatar">("avatar", {})) },
  {
    accessorKey: "status",
    header: "Status",
    cell: analyticsCell(cellRenderer<ComplianceControl, "status">("status", { options: COMPLIANCE_STATUSES })),
  },
  {
    accessorKey: "deadline",
    header: "Deadline",
    cell: analyticsCell(cellRenderer<ComplianceControl, "date">("date", { dateOnly: true })),
  },
  {
    accessorKey: "overdue",
    header: "Overdue",
    cell: analyticsCell(cellRenderer<ComplianceControl, "check">("check", { goodAnswer: "no", labels: { yes: "Overdue" } })),
  },
  {
    accessorKey: "evidenceProgress",
    header: "Evidence (%)",
    cell: analyticsCell(
      cellRenderer<ComplianceControl, "progress">("progress", {
        ...PROGRESS,
        toneFor: (control): "success" | "danger" | "info" => evidenceTone(control),
      }),
    ),
  },
  {
    accessorKey: "evidenceUrl",
    header: "Evidence folder",
    enableSorting: false,
    cell: analyticsCell(
      cellRenderer<ComplianceControl, "link">("link", {
        hrefFor: (control): string => control.evidenceUrl,
        labelFor: (control): string => `Evidence for ${control.id}`,
        newTab: true,
      }),
    ),
  },
  {
    accessorKey: "lastReviewedAt",
    header: "Last reviewed",
    cell: analyticsCell(cellRenderer<ComplianceControl, "date">("date", { mode: "relative" })),
  },
];

/** One line of a control's evidence: a label and its value. */
function Detail({ label, children }: { readonly label: string; readonly children: React.ReactNode }): React.JSX.Element {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm">{children}</dd>
    </div>
  );
}

/** A control's evidence, as its row's panel shows it. */
export function ComplianceEvidence({
  control,
  requested,
}: {
  readonly control: ComplianceControl;
  readonly requested: boolean;
}): React.JSX.Element {
  return (
    <dl className="grid grid-cols-2 gap-4 p-2 sm:grid-cols-4">
      <Detail label="Evidence collected">{evidenceText(control)}</Detail>
      <Detail label="Progress">
        <ProgressCell row={control} value={control.evidenceProgress} config={{ ...PROGRESS, tone: evidenceTone(control) }} />
      </Detail>
      <Detail label="Evidence folder">
        <LinkCell
          row={control}
          value={control.evidenceUrl}
          config={{ hrefFor: (row: ComplianceControl): string => row.evidenceUrl, newTab: true }}
        />
      </Detail>
      <Detail label="Last reviewed">
        <DateCell row={control} value={control.lastReviewedAt} config={{ style: "dateTime" }} />
      </Detail>
      <Detail label="Evidence request">{requested ? "Sent to the owner" : "Not sent"}</Detail>
    </dl>
  );
}

/** A row's panel: the control's evidence, or nothing for a row that is not a control. */
export function compliancePanel<TRow>(requested: EvidenceRequests, original: TRow): React.ReactNode {
  const control = ComplianceControlSchema.safeParse(original);
  return control.success ? <ComplianceEvidence control={control.data} requested={requested.has(control.data.id)} /> : null;
}

/** The frameworks the controls answer to. */
const FRAMEWORKS: readonly { readonly value: string; readonly label: string }[] = [
  "ISO 27001",
  "PDPA 2010",
  "SOC 2",
  "PCI DSS",
].map((value): { value: string; label: string } => ({ value, label: value }));

/**
 * The "Overdue" quick filter, with the API's count of the overdue controls in its name once it has come. A control's
 * deadline and status never change here, so the count is the same for as long as the tracker is open.
 */
export function overdueQuickFilter(counts: FacetCounts): GridQuickFilter {
  const count = countsOf(counts, "overdue").get("true");
  return {
    id: "overdue",
    label: counts.size === 0 ? "Overdue" : `Overdue (${String(count ?? 0)})`,
    node: { kind: "condition", field: "overdue", operator: "eq", value: true },
  };
}

/** What the tracker's features read: the controls, where reviews go, the evidence requests, and the counts. */
export interface ComplianceWiring {
  readonly source: GridQueryPort<ComplianceControl>;
  readonly changes: GridCommandPort<RowChangesCommand>;
  /** The evidence requests as they are now; features are read once, so they read it here. */
  readonly requested: Latest<EvidenceRequests>;
  readonly request: (controlId: string) => void;
  readonly counts: FacetCounts;
}

/**
 * The table's features: the records preset with the two row actions, a panel per control, and the filter builder
 * with the overdue quick filter.
 */
/**
 * The row menu's port: each action reads its control again, so it acts on what the API holds now; a review is sent to
 * the API, an evidence request noted here, and anything else refused with the reason.
 */
export function compliancePort({
  source,
  changes,
  requested,
  request,
}: Omit<ComplianceWiring, "counts">): GridCommandPort<GridRowActionCommand> {
  return {
    execute: async (command: GridRowActionCommand, call: GridCallOptions): Promise<GridCommandResult> => {
      const found = await servedTargetRows(source, { kind: "rows", rowIds: [command.rowId] }, idOf, call);
      if (!found.ok) return gridRejected(command.commandId, found.reason);
      const action = complianceActionOf(found.rows.at(0), command, requested.read(), Date.now());
      if (action.kind === "review") return sendPlanned(changes, command.commandId, action.planned, call);
      if (action.kind === "refused") return gridRejected(command.commandId, action.reason);
      request(action.controlId);
      return gridApplied(command.commandId);
    },
  };
}

/**
 * The table's features: the records preset with the two row actions, a panel per control, and the filter builder
 * with the overdue quick filter.
 */
function featuresFor(wiring: ComplianceWiring): readonly DataTableFeature[] {
  const { requested, counts } = wiring;
  const port = compliancePort(wiring);
  return [
    // The cards come first so the row menu's provider wraps them too; the preset's own cards sit outside it.
    mobileCards(),
    ...recordsPreset({
      mobileCards: false,
      rowSelection: false,
      filtering: {
        columns: {
          framework: {
            kind: "select",
            label: "Framework",
            options: FRAMEWORKS,
          },
          status: { kind: "select", label: "Status", options: COMPLIANCE_STATUSES },
        },
      },
      pagination: { pageSizes: [10, 25, 50] },
      rowActions: {
        port,
        actions: [
          {
            id: "request-evidence",
            label: "Request evidence",
            icon: <MailIcon />,
            disabled: (row): boolean => {
              const control = ComplianceControlSchema.safeParse(row.original);
              return !control.success || !canRequestEvidence(requested.read(), control.data);
            },
          },
          { id: "mark-reviewed", label: "Mark reviewed", icon: <CalendarCheckIcon /> },
        ],
      },
    }),
    filterBuilder({
      columns: {
        overdue: { kind: "boolean", label: "Overdue" },
        framework: { kind: "enum", options: FRAMEWORKS },
        status: { kind: "enum", options: COMPLIANCE_STATUSES },
        owner: { kind: "text" },
      },
    }),
    quickFilters({ quickFilters: [overdueQuickFilter(counts)] }),
    detailPanel({ render: (row): React.ReactNode => compliancePanel(requested.read(), row.original) }),
  ];
}

const COUNTED_FIELDS: readonly string[] = ["overdue"];

/** Extra scenario E10: controls by nearest deadline, with their evidence, an overdue flag and two row actions. */
export function DataTableExtraE10Example(): React.JSX.Element {
  const source = useShowcaseDatasetSource(COMPLIANCE_DATASET, ComplianceControlSchema);
  const facets = useShowcaseDatasetFacets(COMPLIANCE_DATASET);
  const counts = useFacetCounts(facets, COUNTED_FIELDS);
  const kpis = useExtraKpis(COMPLIANCE_DATASET);
  const changes = useRowChanges();
  const [requested, setRequested] = React.useState<EvidenceRequests>(new Set());
  const [latest] = React.useState((): Latest<EvidenceRequests> => latestValue<EvidenceRequests>(new Set()));
  React.useEffect((): void => {
    latest.write(requested);
  }, [latest, requested]);
  const features = React.useMemo(
    (): readonly DataTableFeature[] =>
      featuresFor({
        source,
        changes,
        requested: latest,
        request: (controlId: string): void => {
          setRequested((current): EvidenceRequests => new Set([...current, controlId]));
        },
        counts,
      }),
    [source, changes, latest, counts],
  );
  return (
    <ExtraScenario kpis={kpis} kpiLabel="Key figures of the controls">
      <DataTable
        // The table reads its features once: it starts again when the API's count of overdue controls comes.
        key={counts.size === 0 ? "counting" : "counted"}
        source={source}
        columns={COLUMNS}
        getRowId={(control): string => control.id}
        aria-label="Compliance controls"
        initialState={{ sorting: [{ id: "deadline", desc: false }] }}
        features={features}
      />
    </ExtraScenario>
  );
}
