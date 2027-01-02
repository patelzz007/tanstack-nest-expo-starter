// E8 approval queue on a phone (issue #51, PRESETS.md "Mobile showcase"): each request a card, approved or rejected
// from the card, or many at once from the selection. Every decision is a typed command; a pure handler picks the open
// requests (pending or escalated) it reaches, so a request already decided never changes by accident, and their
// new status is sent to the API (`mobile-approvals`), which also sorts, filters and pages the queue.

import { MobileApprovalRowSchema } from "@repo/contracts/showcase/mobile";
import type { DataTableCheckboxConfig } from "@repo/ui-kit-logic";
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

import { useToast } from "../../../../providers/toast";
import { changeShowcaseRows, useShowcaseBulkTarget, useShowcaseTable } from "../showcase-table-source";
import { type ExtraApproval, extraDateText, extraMoneyText } from "./data-table-extra-sample";

const APPROVALS_DATASET = "mobile-approvals";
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

/** The requests a decision changes: each open request it names; decided and unnamed requests stay as they are. */
export function decidedRequestIds(requests: readonly ExtraApproval[], command: DecideApprovals): string[] {
  const named = new Set(command.requestIds);
  return requests
    .filter((request: ExtraApproval): boolean => named.has(request.id) && isOpenRequest(request))
    .map((request: ExtraApproval): string => request.id);
}

/** A request's id, which the table tracks rows by. */
function requestId(row: ExtraApproval): string {
  return row.id;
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
  const toast = useToast();
  const { source, facets, commands } = useShowcaseTable(APPROVALS_DATASET, MobileApprovalRowSchema);
  const target = useShowcaseBulkTarget(source, requestId);
  const { rowsOf } = target;
  const decide = React.useCallback(
    async (requests: readonly ExtraApproval[], decision: DecideApprovals["decision"]): Promise<void> => {
      const command: DecideApprovals = { kind: "approval.decide", requestIds: requests.map(requestId), decision };
      const ids = decidedRequestIds(requests, command);
      if (ids.length === 0) {
        toast.info("Only pending and escalated requests can be decided.", { title: "Nothing to decide" });
        return;
      }
      if (!(await changeShowcaseRows(commands, ids, { status: decision }))) {
        toast.error("Nothing was changed. Try again.", { title: "The decision was not saved" });
      }
    },
    [commands, toast],
  );
  const actions = React.useMemo(
    (): DataTableAction<ExtraApproval>[] => [
      {
        key: "approve",
        label: "Approve",
        description: "Approve this request",
        icon: CheckIcon,
        tone: "green",
        onPress: (row: ExtraApproval): void => {
          void decide([row], "approved");
        },
      },
      {
        key: "reject",
        label: "Reject",
        description: "Reject this request",
        icon: XIcon,
        tone: "destructive",
        onPress: (row: ExtraApproval): void => {
          void decide([row], "rejected");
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
          onClick: async (selected: ExtraApproval[]): Promise<void> => {
            await decide(await rowsOf(selected), "approved");
          },
        },
        {
          key: "reject-selected",
          label: "Reject selected",
          icon: XIcon,
          variant: "destructive",
          onClick: async (selected: ExtraApproval[]): Promise<void> => {
            await decide(await rowsOf(selected), "rejected");
          },
        },
      ],
    }),
    [decide, rowsOf],
  );
  return (
    <DataTable
      source={source}
      getRowId={requestId}
      facets={facets}
      onQueryChange={target.onQueryChange}
      onSelectionChange={target.onSelectionChange}
      columns={APPROVAL_COLUMNS}
      filters={FILTERS}
      actions={actions}
      checkbox={checkbox}
      renderCard={renderRequestCard}
      pageSize={PAGE_SIZE}
      title="Approvals"
      description="Approve or reject each request, or select several. Only open requests change."
    />
  );
}
