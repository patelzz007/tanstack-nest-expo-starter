// Extra scenario E8, Approval queue (PRESETS.md): requests ticked one by one, by page or every one the filters match,
// then approved or rejected in one go. A decision on every matching row is confirmed with its count first (answer 56),
// and the rows it reaches are found again from the filter and search the grid sends, never from the rows on screen.
// Each row opens to its request, and the last decision can be undone.

import {
  consoleGridWarnings,
  createGridFieldCatalog,
  gridApplied,
  gridRejected,
  type GridBulkActionCommand,
  type GridCommandPort,
  type GridCommandResult,
  type GridFieldCatalog,
} from "@repo/ui-kit-logic";
import { Button } from "@repo/ui/components/button";
import {
  analyticsCell,
  DataTable,
  detailPanel,
  recordsPreset,
  type DataTableColumnDef,
  type DataTableFeature,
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

import { approvalQueueDataset, SAMPLE_CURRENCY, type ApprovalRequest } from "@/features/showcase/sample-data/data-grid";

import {
  createScenarioStore,
  ExtraScenario,
  resolveBulkTarget,
  rowLookup,
  useScenarioStore,
  type ScenarioStore,
} from "./data-table-extra-shared";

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

/** The queue: the requests, and the last decision (`null` before any and once undone). */
export interface ApprovalQueueState {
  readonly requests: readonly ApprovalRequest[];
  readonly last: ApprovalDecisionRecord | null;
}

/** Whether a request still waits for someone to decide. */
export function awaitsDecision(request: ApprovalRequest): boolean {
  return request.status === "pending" || request.status === "escalated";
}

/** The requests after a decision on `ids`: only those still waiting change, and the record lists what they were. */
export function decideRequests(
  requests: readonly ApprovalRequest[],
  ids: readonly string[],
  decision: ApprovalDecision,
): { readonly requests: readonly ApprovalRequest[]; readonly record: ApprovalDecisionRecord } {
  const chosen = new Set(ids);
  const changed: ApprovalChange[] = [];
  const next = requests.map((request): ApprovalRequest => {
    if (!chosen.has(request.id) || !awaitsDecision(request)) {
      return request;
    }
    changed.push({ id: request.id, status: request.status });
    return { ...request, status: decision };
  });
  return { requests: next, record: { decision, changed } };
}

/** The requests with a decision taken back: each request it changed gets its old status again. */
export function undoDecision(requests: readonly ApprovalRequest[], record: ApprovalDecisionRecord): readonly ApprovalRequest[] {
  const before = new Map(record.changed.map((change): [string, ApprovalRequest["status"]] => [change.id, change.status]));
  return requests.map((request): ApprovalRequest => {
    const status = before.get(request.id);
    return status === undefined ? request : { ...request, status };
  });
}

/** The decision a bulk action's id stands for, or `null` for an id the queue does not know. */
export function decisionOf(actionId: string): ApprovalDecision | null {
  if (actionId === "approve") {
    return "approved";
  }
  return actionId === "reject" ? "rejected" : null;
}

/** The fields the queue's filters and search read, under the ids the grid's query names them by. */
export const APPROVAL_CATALOG: GridFieldCatalog<ApprovalRequest> = createGridFieldCatalog<ApprovalRequest>(
  [
    { id: "id", kind: "text", label: "Request", read: (request): string => request.id },
    { id: "title", kind: "text", label: "Title", read: (request): string => request.title },
    { id: "type", kind: "enum", label: "Type", read: (request): string => request.type },
    { id: "requester", kind: "text", label: "Requested by", read: (request): string => request.requester },
    { id: "status", kind: "enum", label: "Status", read: (request): string => request.status },
    { id: "priority", kind: "enum", label: "Priority", read: (request): string => request.priority },
  ],
  consoleGridWarnings,
);

/** The queue after a bulk command, and the grid's answer. A refused command leaves the queue as it was. */
export function executeApprovalCommand(
  state: ApprovalQueueState,
  command: GridBulkActionCommand,
): { readonly state: ApprovalQueueState; readonly result: GridCommandResult } {
  const decision = decisionOf(command.actionId);
  if (decision === null) {
    return { state, result: gridRejected(command.commandId, "The queue has no such action.") };
  }
  const target = resolveBulkTarget(state.requests, command.target, APPROVAL_CATALOG, (request): string => request.id);
  if (!target.ok) {
    return { state, result: gridRejected(command.commandId, target.reason) };
  }
  const decided = decideRequests(state.requests, target.ids, decision);
  if (decided.record.changed.length === 0) {
    return { state, result: gridRejected(command.commandId, "None of these requests is waiting for a decision.") };
  }
  return { state: { requests: decided.requests, last: decided.record }, result: gridApplied(command.commandId) };
}

/** The queue with its last decision undone; as it was when there is none. */
export function undoLastDecision(state: ApprovalQueueState): ApprovalQueueState {
  return state.last === null ? state : { requests: undoDecision(state.requests, state.last), last: null };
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
    cell: analyticsCell(cellRenderer<ApprovalRequest, "currency">("currency", { currency: SAMPLE_CURRENCY })),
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
        <CurrencyCell row={request} value={request.amount} config={{ currency: SAMPLE_CURRENCY }} />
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

/** A row's panel: the request's details, or nothing for a row the queue no longer holds. */
export function approvalPanel(request: ApprovalRequest | undefined): React.ReactNode {
  return request === undefined ? null : <ApprovalRequestDetails request={request} />;
}

const PRIORITY_OPTIONS: readonly { readonly value: ApprovalRequest["priority"]; readonly label: string }[] = [
  { value: "Urgent", label: "Urgent" },
  { value: "Normal", label: "Normal" },
  { value: "Low", label: "Low" },
];

/** The table's features: the records preset with the queue's filters and two decisions, and a panel per request. */
function featuresFor(store: ScenarioStore<ApprovalQueueState>): readonly DataTableFeature[] {
  const requestOf = rowLookup((request: ApprovalRequest): string => request.id);
  const port: GridCommandPort<GridBulkActionCommand> = {
    execute: (command): Promise<GridCommandResult> => {
      const outcome = executeApprovalCommand(store.get(), command);
      store.set(outcome.state);
      return Promise.resolve(outcome.result);
    },
  };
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
        port,
        actions: [
          { id: "approve", label: "Approve", icon: <CheckIcon /> },
          // A rejection can be undone, so picked rows are rejected at once; every matching row still asks first.
          { id: "reject", label: "Reject", icon: <XIcon />, destructive: true, confirm: "all-matching" },
        ],
      },
    }),
    detailPanel({
      render: (row): React.ReactNode => approvalPanel(requestOf(store.get().requests, row.id)),
    }),
  ];
}

/** Extra scenario E8: approve or reject requests, picked or every one the filters match, with a count check and Undo. */
export function DataTableExtraE08Example(): React.JSX.Element {
  const [store] = React.useState((): ScenarioStore<ApprovalQueueState> =>
    createScenarioStore<ApprovalQueueState>({ requests: approvalQueueDataset.rows().toArray(), last: null }),
  );
  const [features] = React.useState((): readonly DataTableFeature[] => featuresFor(store));
  const state = useScenarioStore(store);
  return (
    <ExtraScenario
      kpis={approvalQueueDataset.kpis(state.requests)}
      kpiLabel="Key figures of the queue"
      actions={
        <Button
          variant="outline"
          size="sm"
          disabled={state.last === null}
          onClick={(): void => {
            store.set(undoLastDecision(store.get()));
          }}
        >
          <Undo2Icon aria-hidden="true" />
          {undoLabel(state.last)}
        </Button>
      }
    >
      <DataTable
        data={state.requests}
        columns={COLUMNS}
        getRowId={(request): string => request.id}
        aria-label="Approval requests"
        features={features}
      />
    </ExtraScenario>
  );
}
