// E8 approval queue on a phone (issue #51, PRESETS.md "Mobile showcase"): each request a card, approved or rejected
// from the card, or many at once from the selection. Every decision is a typed command applied by a pure handler that
// decides only open requests (pending or escalated), so a request already decided never changes by accident.

import type { DataTableCheckboxConfig, DataTableClientPagination } from "@repo/ui-kit-logic";
import { Badge, type BadgeTone } from "@repo/ui-native/components/badge";
import {
  DataTable,
  type DataTableAction,
  type DataTableBoundAction,
  type DataTableColumn,
  type DataTableFilter,
} from "@repo/ui-native/components/data-table";
import { DataTableCard } from "@repo/ui-native/components/data-table-card";
import type { LucideIcon } from "@repo/ui-native/components/icon";
import CheckIcon from "lucide-react-native/icons/check";
import XIcon from "lucide-react-native/icons/x";
import * as React from "react";

import { type ExtraApproval, extraApprovals, extraDateText, extraMoneyText } from "./data-table-extra-sample";

const APPROVAL_SEED = 0x0e_08;
const APPROVAL_COUNT = 18;
const PAGE_SIZE = 5;

/** What a request's status reads, and its badge's tone. */
const STATUS_LOOK: Readonly<Record<ExtraApproval["status"], { readonly label: string; readonly tone: BadgeTone }>> = {
  pending: { label: "Pending", tone: "info" },
  escalated: { label: "Escalated", tone: "warning" },
  approved: { label: "Approved", tone: "success" },
  rejected: { label: "Rejected", tone: "destructive" },
};

/** Decides requests: approves or rejects each open one among `requestIds`. */
export interface DecideApprovals {
  readonly kind: "approval.decide";
  readonly requestIds: readonly string[];
  readonly decision: "approved" | "rejected";
}

/** Whether a request still waits for a decision. */
export function isOpenRequest(request: ExtraApproval): boolean {
  return request.status === "pending" || request.status === "escalated";
}

/** Applies a decision: each open request it names takes the decision; decided and unnamed requests stay as they are. */
export function decideApprovals(requests: readonly ExtraApproval[], command: DecideApprovals): ExtraApproval[] {
  const named = new Set(command.requestIds);
  return requests.map((request: ExtraApproval): ExtraApproval =>
    named.has(request.id) && isOpenRequest(request) ? { ...request, status: command.decision } : request,
  );
}

const FILTERS: readonly DataTableFilter[] = [
  {
    key: "status",
    label: "Status",
    options: [
      { value: "pending", label: "Pending" },
      { value: "escalated", label: "Escalated" },
      { value: "approved", label: "Approved" },
      { value: "rejected", label: "Rejected" },
    ],
  },
  { key: "priority", label: "Priority", options: ["Urgent", "Normal", "Low"].map((value: string) => ({ value, label: value })) },
];

const PAGINATION: DataTableClientPagination<ExtraApproval> = {
  mode: "client",
  getRowId: (row: ExtraApproval): string => row.id,
};

/** A request's status as a badge. */
function RequestStatusBadge({ status }: { readonly status: ExtraApproval["status"] }): React.JSX.Element {
  const look = STATUS_LOOK[status];
  return <Badge label={look.label} tone={look.tone} variant="light" size="sm" />;
}

/** How long a request has waited, in whole days. */
export function waitingText(ageDays: number): string {
  if (ageDays === 0) {
    return "Today";
  }
  return ageDays === 1 ? "1 day" : `${String(ageDays)} days`;
}

export const APPROVAL_COLUMNS: readonly DataTableColumn<ExtraApproval>[] = [
  { id: "title", header: "Request", width: "lg", value: (row: ExtraApproval): string => `${row.title} ${row.id}` },
  { id: "requester", header: "Requester", width: "lg", value: (row: ExtraApproval): string => row.requester },
  {
    id: "status",
    header: "Status",
    value: (row: ExtraApproval): string => row.status,
  },
  { id: "priority", header: "Priority", width: "sm", value: (row: ExtraApproval): string => row.priority },
  {
    id: "amount",
    header: "Amount",
    align: "end",
    value: (row: ExtraApproval): number | null => row.amount,
  },
  { id: "dueOn", header: "Due", value: (row: ExtraApproval): string => row.dueOn },
];

/** Each request as a card: what it is, who asks, its status, then what the decision needs. */
function renderRequestCard(row: ExtraApproval, actions: readonly DataTableBoundAction[]): React.ReactNode {
  return (
    <DataTableCard
      title={`${row.title} · ${row.id}`}
      subtitle={`${row.requester}, to ${row.approver}`}
      badge={<RequestStatusBadge status={row.status} />}
      fields={[
        { label: "Amount", value: extraMoneyText(row.amount) },
        { label: "Priority", value: row.priority },
        { label: "Waiting", value: waitingText(row.ageDays) },
        { label: "Due", value: extraDateText(row.dueOn) },
      ]}
      actions={isOpenRequest(row) ? actions : []}
    />
  );
}

export function DataTableExtraE08Example(): React.JSX.Element {
  const [requests, setRequests] = React.useState((): readonly ExtraApproval[] => extraApprovals(APPROVAL_SEED, APPROVAL_COUNT));
  const decide = React.useCallback((requestIds: readonly string[], decision: DecideApprovals["decision"]): void => {
    setRequests((current: readonly ExtraApproval[]): ExtraApproval[] =>
      decideApprovals(current, { kind: "approval.decide", requestIds, decision }),
    );
  }, []);
  const actions = React.useMemo(
    (): DataTableAction<ExtraApproval>[] => [
      {
        key: "approve",
        label: "Approve",
        description: "Approve this request",
        icon: CheckIcon,
        tone: "green",
        onPress: (row: ExtraApproval): void => {
          decide([row.id], "approved");
        },
      },
      {
        key: "reject",
        label: "Reject",
        description: "Reject this request",
        icon: XIcon,
        tone: "destructive",
        onPress: (row: ExtraApproval): void => {
          decide([row.id], "rejected");
        },
      },
    ],
    [decide],
  );
  const checkbox = React.useMemo(
    (): DataTableCheckboxConfig<ExtraApproval, LucideIcon> => ({
      bulkActions: [
        {
          key: "approve-selected",
          label: "Approve selected",
          icon: CheckIcon,
          onClick: (selected: ExtraApproval[]): void => {
            decide(
              selected.map((row: ExtraApproval): string => row.id),
              "approved",
            );
          },
        },
        {
          key: "reject-selected",
          label: "Reject selected",
          icon: XIcon,
          variant: "destructive",
          onClick: (selected: ExtraApproval[]): void => {
            decide(
              selected.map((row: ExtraApproval): string => row.id),
              "rejected",
            );
          },
        },
      ],
    }),
    [decide],
  );
  return (
    <DataTable
      data={requests}
      columns={APPROVAL_COLUMNS}
      filters={FILTERS}
      actions={actions}
      checkbox={checkbox}
      renderCard={renderRequestCard}
      pagination={PAGINATION}
      pageSize={PAGE_SIZE}
      title="Approvals"
      description="Approve or reject each request, or select several. Only open requests change."
    />
  );
}
