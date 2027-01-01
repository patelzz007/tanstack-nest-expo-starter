// Extra scenario E8, Approval queue: requests waiting for a decision, for row selection across every matching row
// (with answer 56's count confirmation), bulk approve and reject, a detail panel and undo. Money requests carry an
// amount in sen; leave and access requests carry none.

import { z } from "zod";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import { sampleTeam } from "../toolkit/sample-names";
import type { SampleRandom } from "../toolkit/sample-random";
import { addDays, DAY_MS, instantBetween, localDateOf, SAMPLE_AS_OF_MS } from "../toolkit/sample-time";
import { moneyBetween, recordId, SAMPLE_CURRENCY, sumMinorUnits } from "../toolkit/sample-values";

const RequestTypeSchema = z.enum(["expense", "purchase", "refund", "leave", "access"]);
type RequestType = z.output<typeof RequestTypeSchema>;

/** Each request type's title, and whether it asks for money. */
const REQUEST_TYPES: Readonly<Record<RequestType, { readonly title: string; readonly money: boolean }>> = {
  expense: { title: "Travel claim", money: true },
  purchase: { title: "Purchase order", money: true },
  refund: { title: "Customer refund", money: true },
  leave: { title: "Annual leave", money: false },
  access: { title: "System access", money: false },
};

/** One request. `amount` is in sen, or null for a request that asks for no money. */
export const ApprovalRequestSchema = z.object({
  id: z.string(),
  type: RequestTypeSchema,
  title: z.string(),
  requester: z.string(),
  approver: z.string(),
  status: z.enum(["pending", "approved", "rejected", "escalated"]),
  priority: z.enum(["Low", "Normal", "Urgent"]),
  amount: z.int().min(0).nullable(),
  submittedAt: z.int().max(SAMPLE_AS_OF_MS),
  ageDays: z.int().min(0),
  dueOn: z.iso.date(),
});

/** One request. */
export type ApprovalRequest = z.output<typeof ApprovalRequestSchema>;

/** The requests. */
function generate(random: SampleRandom, size: number): ApprovalRequest[] {
  const staff = sampleTeam(random.fork("staff"), 20);
  const approvers = sampleTeam(random.fork("approvers"), 4);
  return Array.from({ length: size }, (_, index): ApprovalRequest => {
    const type = random.pick<RequestType>(["expense", "purchase", "refund", "leave", "access"]);
    const submittedAt = instantBetween(random, SAMPLE_AS_OF_MS - 30 * DAY_MS, SAMPLE_AS_OF_MS);
    return {
      id: recordId("APR", index + 1, 4),
      type,
      title: REQUEST_TYPES[type].title,
      requester: random.pick(staff).fullName,
      approver: random.pick(approvers).fullName,
      status: random.weighted<ApprovalRequest["status"]>([
        { value: "pending", weight: 6 },
        { value: "approved", weight: 2 },
        { value: "rejected", weight: 1 },
        { value: "escalated", weight: 1 },
      ]),
      priority: random.weighted<ApprovalRequest["priority"]>([
        { value: "Low", weight: 2 },
        { value: "Normal", weight: 6 },
        { value: "Urgent", weight: 2 },
      ]),
      amount: REQUEST_TYPES[type].money ? moneyBetween(random, 20, 25_000) : null,
      submittedAt,
      ageDays: Math.floor((SAMPLE_AS_OF_MS - submittedAt) / DAY_MS),
      dueOn: addDays(localDateOf(submittedAt), random.integer(2, 14)),
    };
  });
}

/** Whether a request still waits for a decision: pending, or escalated to a higher approver. */
function awaitsDecision(row: ApprovalRequest): boolean {
  return row.status === "pending" || row.status === "escalated";
}

/** The KPI strip: requests waiting (pending or escalated), and the money they ask for. */
function kpis(rows: readonly ApprovalRequest[]): SampleKpiInput[] {
  const amounts = rows.flatMap((row): number[] => (row.amount === null ? [] : [row.amount]));
  return [
    {
      id: "pending",
      label: "Awaiting a decision",
      format: { type: "number" },
      value: { current: rows.filter(awaitsDecision).length, polarity: "lower" },
    },
    {
      id: "requests",
      label: "Money requests",
      format: { type: "number" },
      value: { current: amounts.length },
      source: { columnId: "amount", aggregation: "count" },
    },
    {
      id: "amount",
      label: "Amount requested",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      value: { current: sumMinorUnits(amounts), polarity: "neutral" },
      source: { columnId: "amount", aggregation: "sum" },
    },
  ];
}

/** Extra scenario E8's dataset. */
export const approvalQueueDataset = defineSampleDataset<ApprovalRequest>({
  scenario: {
    id: "approval-queue",
    number: "E8",
    title: "Approval queue",
    catalogue: "extra",
    entry: "DataTable",
    preset: "reviewQueue",
  },
  mode: "eager",
  rowSchema: ApprovalRequestSchema,
  rowId: (row): string => row.id,
  defaultSize: 150,
  maxSize: 5000,
  columns: [
    { id: "id", header: "Request", renderer: "text", pin: "left" },
    { id: "title", header: "Title", renderer: "text" },
    { id: "type", header: "Type", renderer: "badge" },
    { id: "requester", header: "Requested by", renderer: "avatar" },
    { id: "approver", header: "Approver", renderer: "avatar" },
    { id: "status", header: "Status", renderer: "status" },
    { id: "priority", header: "Priority", renderer: "badge" },
    {
      id: "amount",
      header: "Amount",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    { id: "submittedAt", header: "Submitted", renderer: "date", format: { type: "relativeTime" } },
    { id: "ageDays", header: "Age (days)", renderer: "number", format: { type: "number" } },
    { id: "dueOn", header: "Due", renderer: "date", format: { type: "localDate" } },
  ],
  generate,
  kpis,
});
