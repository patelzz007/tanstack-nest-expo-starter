// Extra scenario E8, Approval queue (PRESETS.md): requests ticked one by one, by page or every one the filters match,
// then approved or rejected in one go. A decision on every matching row is confirmed with its count first (answer 56),
// and the rows it reaches are found by the API from the filter and search the grid sends, never from the rows on
// screen. The decision is one change of those requests, which the API makes (`/showcase-datasets/approval-queue`, #51).
// Each row opens to its request, and the last decision can be undone: the requests it changed are put back.

import type { GridFilterGroup } from "@repo/contracts";
import { type ApprovalRequest, ApprovalRequestSchema } from "@repo/contracts/showcase";
import {
  gridRejected,
  type GridBulkActionCommand,
  type GridCallOptions,
  type GridCommandPort,
  type GridCommandResult,
} from "@repo/ui-kit-logic";
import { Button } from "@repo/ui/components/button";
import {
  analyticsCell,
  DataTable,
  detailPanel,
  recordsPreset,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridQueryPort,
} from "@repo/ui/components/data-table";
import {
  AvatarCell,
  cellRenderer,
  CurrencyCell,
  DateCell,
  StatusCell,
  type StatusCellOption,
} from "@repo/ui/components/data-table-cells/data-table-cells";
import { CheckIcon, Undo2Icon, XIcon } from "lucide-react";
import * as React from "react";

import { type ShowcaseRowWrite, useShowcaseDatasetSource } from "@/features/showcase/application/showcase-dataset-source";

import {
  EXTRA_CURRENCY,
  ExtraScenario,
  oneOfFilter,
  sendPlanned,
  servedTargetRows,
  useExtraKpis,
  useRowChanges,
  type RowChangesCommand,
} from "./data-table-extra-shared";

/** The dataset the queue reads. */
export const APPROVALS_DATASET = "approval-queue";

// ---------------------------------------------------------------------------------------------------------------------
// The approval queue.
// ---------------------------------------------------------------------------------------------------------------------

/** A decision on requests. */
export type ApprovalDecision = "approved" | "rejected";

/** One request a decision changed, and the status it had before. */
export interface ApprovalChange {
  readonly id: string;
  readonly status: ApprovalRequest["status"];
}

/** What the last decision changed, so Undo can put it back. */
export interface ApprovalDecisionRecord {
  readonly decision: ApprovalDecision;
  readonly changed: readonly ApprovalChange[];
}

/** Whether a request still waits for someone to decide. */
export function awaitsDecision(request: ApprovalRequest): boolean {
  return request.status === "pending" || request.status === "escalated";
}

/** The decision a bulk action's id stands for, or `null` for an id the queue does not know. */
export function decisionOf(actionId: string): ApprovalDecision | null {
  if (actionId === "approve") {
    return "approved";
  }
  return actionId === "reject" ? "rejected" : null;
}

/** The statuses of a request still waiting for someone to decide. */
const WAITING: readonly ApprovalRequest["status"][] = ["pending", "escalated"];

/** What a decision on `requests` (as the API holds them now) changes: each one still waiting, with its status. */
export function decisionRecordOf(requests: readonly ApprovalRequest[], decision: ApprovalDecision): ApprovalDecisionRecord {
  const changed = requests.filter(awaitsDecision).map((request): ApprovalChange => ({ id: request.id, status: request.status }));
  return { decision, changed };
}

/** A filter of the requests among `ids` whose status is one of `statuses`. */
function requestsFilter(ids: readonly string[], statuses: readonly string[]): GridFilterGroup {
  return {
    kind: "group",
    combinator: "and",
    children: [...oneOfFilter("id", ids).children, ...oneOfFilter("status", statuses).children],
  };
}

/** The one write that makes `record`'s decision: each request it lists, if it is still waiting, takes the decision. */
export function decisionWrites(record: ApprovalDecisionRecord): readonly ShowcaseRowWrite[] {
  return [
    {
      kind: "changeMatching",
      datasetId: APPROVALS_DATASET,
      match: {
        filter: requestsFilter(
          record.changed.map((change) => change.id),
          WAITING,
        ),
        search: "",
      },
      changes: { status: record.decision },
    },
  ];
}

/**
 * The writes that take `record`'s decision back: one per status the requests had, each putting that status back on
 * the requests that had it, if they still hold the decision.
 */
export function undoWrites(record: ApprovalDecisionRecord): readonly ShowcaseRowWrite[] {
  return WAITING.flatMap((status): ShowcaseRowWrite[] => {
    const ids = record.changed.filter((change) => change.status === status).map((change) => change.id);
    return ids.length === 0
      ? []
      : [
          {
            kind: "changeMatching",
            datasetId: APPROVALS_DATASET,
            match: { filter: requestsFilter(ids, [record.decision]), search: "" },
            changes: { status },
          },
        ];
  });
}

/** What the queue's bulk port needs: where the requests are, how to send changes, and who keeps the last decision. */
export interface ApprovalPortOptions {
  readonly source: GridQueryPort<ApprovalRequest>;
  readonly changes: GridCommandPort<RowChangesCommand>;
  /** Told of each decision the API made, so Undo can take it back. */
  readonly decided: (record: ApprovalDecisionRecord) => void;
}

/**
 * The queue's bulk port: it reads the requests the target reaches (the API matches them), keeps the ones still
 * waiting, and sends the decision as one change of them. An unknown action, a target it cannot read, or one where no
 * request waits, is refused with the reason.
 */
export function approvalPort({ source, changes, decided }: ApprovalPortOptions): GridCommandPort<GridBulkActionCommand> {
  return {
    execute: async (command: GridBulkActionCommand, call: GridCallOptions): Promise<GridCommandResult> => {
      const decision = decisionOf(command.actionId);
      if (decision === null) return gridRejected(command.commandId, "The queue has no such action.");
      const found = await servedTargetRows(source, command.target, (request): string => request.id, call);
      if (!found.ok) return gridRejected(command.commandId, found.reason);
      const record = decisionRecordOf(found.rows, decision);
      if (record.changed.length === 0) {
        return gridRejected(command.commandId, "None of these requests is waiting for a decision.");
      }
      const result = await sendPlanned(changes, command.commandId, { ok: true, changes: decisionWrites(record) }, call);
      if (result.kind === "applied") decided(record);
      return result;
    },
  };
}

/** The Undo button's words for the last decision. */
export function undoLabel(last: ApprovalDecisionRecord | null): string {
  if (last === null) {
    return "Nothing to undo";
  }
  const count = last.changed.length;
  const verb = last.decision === "approved" ? "approving" : "rejecting";
  return `Undo ${verb} ${String(count)} ${count === 1 ? "request" : "requests"}`;
}

/** The statuses, with their words and tones. */
export const APPROVAL_STATUSES: readonly StatusCellOption[] = [
  { value: "pending", label: "Pending", tone: "info" },
  { value: "escalated", label: "Escalated", tone: "warning" },
  { value: "approved", label: "Approved", tone: "success" },
  { value: "rejected", label: "Rejected", tone: "danger" },
];

/** Each request type's words. */
const APPROVAL_TYPE_LABELS: Readonly<Record<ApprovalRequest["type"], string>> = {
  expense: "Expense",
  purchase: "Purchase",
  refund: "Refund",
  leave: "Leave",
  access: "Access",
};

const APPROVAL_TYPE_ORDER: readonly ApprovalRequest["type"][] = ["expense", "purchase", "refund", "leave", "access"];

/** The request types with their words, in the order the Type filter lists them. */
export const APPROVAL_TYPES: readonly { readonly value: string; readonly label: string }[] = APPROVAL_TYPE_ORDER.map(
  (value): { readonly value: string; readonly label: string } => ({ value, label: APPROVAL_TYPE_LABELS[value] }),
);

/** A request type's words. */
export function approvalTypeLabel(type: ApprovalRequest["type"]): string {
  return APPROVAL_TYPE_LABELS[type];
}

/** How long a request has waited, in days. */
export function waitingText(days: number): string {
  return `${String(days)} ${days === 1 ? "day" : "days"}`;
}

/** A priority's badge: urgent stands out, normal is quiet, low is an outline. */
export function priorityVariant(priority: ApprovalRequest["priority"]): "red" | "secondary" | "outline" {
  if (priority === "Urgent") {
    return "red";
  }
  return priority === "Normal" ? "secondary" : "outline";
}

const COLUMNS: readonly DataTableColumnDef<ApprovalRequest>[] = [
  { accessorKey: "id", header: "Request" },
  { accessorKey: "title", header: "Title" },
  {
    accessorKey: "type",
    header: "Type",
    cell: analyticsCell(
      cellRenderer<ApprovalRequest, "badge">("badge", {
        variant: "outline",
        labelFor: (request): string => approvalTypeLabel(request.type),
      }),
    ),
  },
  {
    accessorKey: "requester",
    header: "Requested by",
    cell: analyticsCell(cellRenderer<ApprovalRequest, "avatar">("avatar", {})),
  },
  {
    accessorKey: "status",
    header: "Status",
    cell: analyticsCell(cellRenderer<ApprovalRequest, "status">("status", { options: APPROVAL_STATUSES })),
  },
  {
    accessorKey: "priority",
    header: "Priority",
    cell: analyticsCell(
      cellRenderer<ApprovalRequest, "badge">("badge", {
        variantFor: (request): "red" | "secondary" | "outline" => priorityVariant(request.priority),
      }),
    ),
  },
  {
    accessorKey: "amount",
    header: "Amount",
    meta: { align: "end" },
    cell: analyticsCell(cellRenderer<ApprovalRequest, "currency">("currency", { currency: EXTRA_CURRENCY })),
  },
  {
    accessorKey: "submittedAt",
    header: "Submitted",
    cell: analyticsCell(cellRenderer<ApprovalRequest, "date">("date", { mode: "relative" })),
  },
  { accessorKey: "dueOn", header: "Due", cell: analyticsCell(cellRenderer<ApprovalRequest, "date">("date", { dateOnly: true })) },
];

/** One line of a request's details: a label and its value. */
function Detail({ label, children }: { readonly label: string; readonly children: React.ReactNode }): React.JSX.Element {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm">{children}</dd>
    </div>
  );
}

/** A request's details, as its row's panel shows them. */
export function ApprovalRequestDetails({ request }: { readonly request: ApprovalRequest }): React.JSX.Element {
  return (
    <dl className="grid grid-cols-2 gap-4 p-2 sm:grid-cols-4">
      <Detail label="Request">{`${request.title} (${approvalTypeLabel(request.type)})`}</Detail>
      <Detail label="Requested by">
        <AvatarCell row={request} value={request.requester} config={{}} />
      </Detail>
      <Detail label="Approver">
        <AvatarCell row={request} value={request.approver} config={{}} />
      </Detail>
      <Detail label="Status">
        <StatusCell row={request} value={request.status} config={{ options: APPROVAL_STATUSES }} />
      </Detail>
      <Detail label="Amount">
        <CurrencyCell row={request} value={request.amount} config={{ currency: EXTRA_CURRENCY }} />
      </Detail>
      <Detail label="Submitted">
        <DateCell row={request} value={request.submittedAt} config={{ style: "dateTime" }} />
      </Detail>
      <Detail label="Waiting">{waitingText(request.ageDays)}</Detail>
      <Detail label="Due">
        <DateCell row={request} value={request.dueOn} config={{ dateOnly: true, style: "fullDate" }} />
      </Detail>
    </dl>
  );
}

/** A row's panel: the request's details, or nothing for a row that is not a request. */
export function approvalPanel<TRow>(original: TRow): React.ReactNode {
  const request = ApprovalRequestSchema.safeParse(original);
  return request.success ? <ApprovalRequestDetails request={request.data} /> : null;
}

const PRIORITY_OPTIONS: readonly { readonly value: ApprovalRequest["priority"]; readonly label: string }[] = [
  { value: "Urgent", label: "Urgent" },
  { value: "Normal", label: "Normal" },
  { value: "Low", label: "Low" },
];

/** The table's features: the records preset with the queue's filters and two decisions, and a panel per request. */
function featuresFor(options: ApprovalPortOptions): readonly DataTableFeature[] {
  return [
    ...recordsPreset({
      filtering: {
        columns: {
          status: { kind: "select", label: "Status", options: APPROVAL_STATUSES },
          type: { kind: "select", label: "Type", options: APPROVAL_TYPES },
          priority: { kind: "select", label: "Priority", options: PRIORITY_OPTIONS },
        },
      },
      pagination: { pageSizes: [10, 25, 50] },
      bulkActions: {
        port: approvalPort(options),
        actions: [
          { id: "approve", label: "Approve", icon: <CheckIcon /> },
          // A rejection can be undone, so picked rows are rejected at once; every matching row still asks first.
          { id: "reject", label: "Reject", icon: <XIcon />, destructive: true, confirm: "all-matching" },
        ],
      },
    }),
    detailPanel({ render: (row): React.ReactNode => approvalPanel(row.original) }),
  ];
}

/** Extra scenario E8: approve or reject requests, picked or every one the filters match, with a count check and Undo. */
export function DataTableExtraE08Example(): React.JSX.Element {
  const source = useShowcaseDatasetSource(APPROVALS_DATASET, ApprovalRequestSchema);
  const kpis = useExtraKpis(APPROVALS_DATASET);
  const changes = useRowChanges();
  const [last, setLast] = React.useState<ApprovalDecisionRecord | null>(null);
  const features = React.useMemo(
    (): readonly DataTableFeature[] => featuresFor({ source, changes, decided: setLast }),
    [source, changes],
  );
  /** Takes the last decision back, once the API has put the requests back. */
  const undo = (record: ApprovalDecisionRecord): void => {
    void changes
      .execute({ type: "showcase.change-rows", commandId: crypto.randomUUID(), changes: undoWrites(record) }, {})
      .then((result): void => {
        if (result.kind === "applied") setLast(null);
      });
  };
  return (
    <ExtraScenario
      kpis={kpis}
      kpiLabel="Key figures of the queue"
      actions={
        <Button
          variant="outline"
          size="sm"
          disabled={last === null}
          onClick={
            last === null
              ? undefined
              : (): void => {
                  undo(last);
                }
          }
        >
          <Undo2Icon aria-hidden="true" />
          {undoLabel(last)}
        </Button>
      }
    >
      <DataTable
        source={source}
        columns={COLUMNS}
        getRowId={(request): string => request.id}
        aria-label="Approval requests"
        features={features}
      />
    </ExtraScenario>
  );
}
