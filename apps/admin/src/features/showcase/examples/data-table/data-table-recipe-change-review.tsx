import { Badge } from "@repo/ui/components/badge";
import {
  DataTable,
  rowActions,
  rowStatus,
  sideSheet,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridRowStatus,
} from "@repo/ui/components/data-table";
import { Check, X } from "lucide-react";
import * as React from "react";
import { z } from "zod";

import { DataTableFrame } from "./data-table-frame";

const changeKindSchema = z.enum(["added", "changed", "removed"]);
type ChangeKind = z.output<typeof changeKindSchema>;
const decisionSchema = z.enum(["pending", "approved", "rejected"]);
type Decision = z.output<typeof decisionSchema>;

/** One proposed change to a pricing configuration, waiting for review. The side sheet reads a row back through it. */
const proposedChangeSchema = z.object({
  id: z.string(),
  key: z.string(),
  kind: changeKindSchema,
  /** The value before the change; absent for an added key. */
  before: z.string().optional(),
  /** The value after the change; absent for a removed key. */
  after: z.string().optional(),
  author: z.string(),
  decision: decisionSchema,
});

/** One proposed change. */
type ProposedChange = z.output<typeof proposedChangeSchema>;

export const CHANGES: readonly ProposedChange[] = [
  {
    id: "c-1",
    key: "plans.team.price",
    kind: "changed",
    before: "MYR 49",
    after: "MYR 59",
    author: "Aisha Rahman",
    decision: "pending",
  },
  { id: "c-2", key: "plans.team.seats", kind: "changed", before: "10", after: "20", author: "Aisha Rahman", decision: "pending" },
  { id: "c-3", key: "plans.business.sso", kind: "added", after: "true", author: "Ben Ortega", decision: "pending" },
  { id: "c-4", key: "plans.starter.trialDays", kind: "removed", before: "30", author: "Ben Ortega", decision: "pending" },
  { id: "c-5", key: "currency.default", kind: "changed", before: "USD", after: "MYR", author: "Chen Wei", decision: "pending" },
];

/**
 * The row mark for each kind of change: a check for an added key, a pencil for a changed one, and struck through for
 * a removed one. The words are the recipe's own (`ROW_STATUS_WORDS`), so the marks say "Added", "Changed", "Removed".
 */
const ROW_STATUS: Readonly<Record<ChangeKind, GridRowStatus>> = { added: "saved", changed: "draft", removed: "deleted" };

/** What each mark says to a screen reader and in its tooltip. */
const ROW_STATUS_WORDS: Partial<Record<GridRowStatus, string>> = { saved: "Added", draft: "Changed", deleted: "Removed" };

/** The row mark of a change of this kind, or `null` for a value that is not a kind. */
export function changeRowStatus(kind: string): GridRowStatus | null {
  const parsed = changeKindSchema.safeParse(kind);
  return parsed.success ? ROW_STATUS[parsed.data] : null;
}
/** The changes with one decided. A pure step, so it is testable. */
export function decide(changes: readonly ProposedChange[], id: string, decision: Decision): ProposedChange[] {
  return changes.map((change): ProposedChange => (change.id === id ? { ...change, decision } : change));
}

/** How many changes are still waiting. */
export function pendingCount(changes: readonly ProposedChange[]): number {
  return changes.filter((change) => change.decision === "pending").length;
}

const DECISION_BADGE: Readonly<
  Record<Decision, { readonly label: string; readonly variant: "warning-light" | "success-light" | "destructive-light" }>
> = {
  pending: { label: "Pending", variant: "warning-light" },
  approved: { label: "Approved", variant: "success-light" },
  rejected: { label: "Rejected", variant: "destructive-light" },
};

const KIND_LABEL: Readonly<Record<ChangeKind, string>> = { added: "Added", changed: "Changed", removed: "Removed" };

const COLUMNS: readonly DataTableColumnDef<ProposedChange>[] = [
  {
    accessorKey: "key",
    header: "Setting",
    size: 230,
    cell: ({ row }): React.JSX.Element => <span className="font-mono text-xs">{row.original.key}</span>,
  },
  { accessorKey: "kind", header: "Change", size: 110, cell: ({ row }): string => KIND_LABEL[row.original.kind] },
  { accessorKey: "author", header: "Proposed by", size: 150 },
  {
    accessorKey: "decision",
    header: "Review",
    size: 120,
    cell: ({ row }): React.JSX.Element => {
      const badge = DECISION_BADGE[row.original.decision];
      return <Badge variant={badge.variant}>{badge.label}</Badge>;
    },
  },
];
/** One side of a change, before or after, tinted by which side it is. */
function ValueBlock({
  label,
  value,
  tone,
}: {
  readonly label: string;
  readonly value: string | undefined;
  readonly tone: "before" | "after";
}): React.JSX.Element {
  return (
    <div className="grid gap-1">
      <span className="text-xs text-muted-foreground">{label}</span>
      <code
        className={
          tone === "before"
            ? "rounded-md bg-destructive-soft px-2 py-1 text-destructive"
            : "rounded-md bg-success-soft px-2 py-1 text-success-foreground"
        }
      >
        {value ?? "(not set)"}
      </code>
    </div>
  );
}

/** The side sheet of a change: its before and after, and who proposed it. */
export function ChangePanel({ change }: { readonly change: ProposedChange }): React.JSX.Element {
  return (
    <div className="grid gap-4 text-sm">
      <ValueBlock label="Before" value={change.before} tone="before" />
      <ValueBlock label="After" value={change.after} tone="after" />
      <p className="text-muted-foreground">Proposed by {change.author}.</p>
    </div>
  );
}

/** Whether a row's change still waits for a decision, read off its review column. */
function isPendingRow(value: string): boolean {
  return value === "pending";
}

/**
 * The review's features: each row's mark, the before and after in a side sheet, and Approve and Reject in the row
 * menu while the change is pending. A feature's callbacks serve every row type, so they read the row back through the
 * change schema, or by a column's value.
 */
export function changeReviewFeatures(onDecide: (changeId: string, decision: Decision) => void): readonly DataTableFeature[] {
  return [
    rowStatus({
      statusOf: (row) => changeRowStatus(row.getValue<string>("kind")),
      labels: { column: "Mark", status: ROW_STATUS_WORDS },
    }),
    sideSheet({
      title: (row): string => row.getValue<string>("key"),
      // The rows are the review's own changes, so each reads back whole.
      render: (row): React.ReactNode => <ChangePanel change={proposedChangeSchema.parse(row.original)} />,
    }),
    rowActions({
      rowLabel: (row): string => row.getValue<string>("key"),
      actions: [
        {
          id: "approve",
          label: "Approve",
          icon: <Check />,
          visible: (row): boolean => isPendingRow(row.getValue<string>("decision")),
          onSelect: (row): void => {
            onDecide(row.id, "approved");
          },
        },
        {
          id: "reject",
          label: "Reject",
          icon: <X />,
          destructive: true,
          visible: (row): boolean => isPendingRow(row.getValue<string>("decision")),
          onSelect: (row): void => {
            onDecide(row.id, "rejected");
          },
        },
      ],
    }),
  ];
}

/** A row's stable id. */
function getChangeId(change: ProposedChange): string {
  return change.id;
}

/**
 * Recipe: reviewing a change set. Each row is marked as added, changed or removed (struck through); its sheet shows
 * the before and after. Approve and Reject sit in the row menu while the change is pending.
 */
export function DataTableRecipeChangeReview(): React.JSX.Element {
  const [changes, setChanges] = React.useState<readonly ProposedChange[]>(CHANGES);
  // Built once: the table reads its feature list on its first render. `setChanges` never changes.
  const [features] = React.useState((): readonly DataTableFeature[] =>
    changeReviewFeatures((changeId: string, decision: Decision): void => {
      setChanges((current) => decide(current, changeId, decision));
    }),
  );

  const waiting = pendingCount(changes);
  return (
    <DataTableFrame
      title="Pricing changes"
      description={waiting === 0 ? "Every change is reviewed." : `${String(waiting)} waiting for review.`}
    >
      <DataTable data={changes} columns={COLUMNS} getRowId={getChangeId} aria-label="Pricing changes" features={features} />
    </DataTableFrame>
  );
}
