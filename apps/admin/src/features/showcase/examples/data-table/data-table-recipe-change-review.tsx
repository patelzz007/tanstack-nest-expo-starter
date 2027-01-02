import type { GridFilterGroup } from "@repo/contracts";
import {
  type PricingChangeKind,
  type PricingChangeRow,
  PricingChangeKindSchema,
  PricingChangeRowSchema,
  type PricingDecision,
} from "@repo/contracts/showcase";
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

import {
  figureKey,
  type ShowcaseDatasetFigure,
  useShowcaseDatasetFigures,
  useShowcaseDatasetSource,
} from "@/features/showcase/application/showcase-dataset-source";

import { type RowChangesCommand, useRowChanges } from "./data-table-extra-shared";
import { DataTableFrame } from "./data-table-frame";

type ChangeKind = PricingChangeKind;
type Decision = PricingDecision;

/** One proposed change to a pricing configuration, as the API keeps it. The side sheet reads a row back through it. */
type ProposedChange = PricingChangeRow;

/** The API's proposed changes, which only this recipe decides. */
export const CHANGES_DATASET = "pricing-changes";

/** The changes still waiting for a decision. */
const PENDING: GridFilterGroup = {
  kind: "group",
  combinator: "and",
  children: [{ kind: "condition", field: "decision", operator: "eq", value: "pending" }],
};

/** The count of the changes, which the API works out. */
const CHANGE_COUNT: readonly ShowcaseDatasetFigure[] = [{ field: "id", aggregation: "count" }];

/** The key of that count among the API's figures. */
const COUNT_KEY = figureKey({ field: "id", aggregation: "count" });

/** How many changes wait, among the API's figures of the pending ones: none when it counted none. */
export function waitingOf(figures: ReadonlyMap<string, number>): number {
  return figures.get(COUNT_KEY) ?? 0;
}

/** The command that decides one change: a change of its decision on the API. */
export function decisionCommand(changeId: string, decision: Decision): RowChangesCommand {
  return {
    type: "showcase.change-rows",
    commandId: crypto.randomUUID(),
    changes: [{ datasetId: CHANGES_DATASET, rowId: changeId, changes: { decision }, version: null }],
  };
}

/**
 * The row mark for each kind of change: a check for an added key, a pencil for a changed one, and struck through for
 * a removed one. The words are the recipe's own (`ROW_STATUS_WORDS`), so the marks say "Added", "Changed", "Removed".
 */
const ROW_STATUS: Readonly<Record<ChangeKind, GridRowStatus>> = { added: "saved", changed: "draft", removed: "deleted" };

/** What each mark says to a screen reader and in its tooltip. */
const ROW_STATUS_WORDS: Partial<Record<GridRowStatus, string>> = { saved: "Added", draft: "Changed", deleted: "Removed" };

/** The row mark of a change of this kind, or `null` for a value that is not a kind. */
export function changeRowStatus(kind: string): GridRowStatus | null {
  const parsed = PricingChangeKindSchema.safeParse(kind);
  return parsed.success ? ROW_STATUS[parsed.data] : null;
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
  readonly value: string | null;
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
      render: (row): React.ReactNode => <ChangePanel change={PricingChangeRowSchema.parse(row.original)} />,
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
 * the before and after. Approve and Reject sit in the row menu while the change is pending; each is a change of its
 * decision on the API, and the API counts what still waits.
 */
export function DataTableRecipeChangeReview(): React.JSX.Element {
  const source = useShowcaseDatasetSource(CHANGES_DATASET, PricingChangeRowSchema);
  const changes = useRowChanges();
  const waiting = waitingOf(useShowcaseDatasetFigures(CHANGES_DATASET, CHANGE_COUNT, { filter: PENDING, search: "" }));
  const features = React.useMemo(
    (): readonly DataTableFeature[] =>
      changeReviewFeatures((changeId: string, decision: Decision): void => {
        void changes.execute(decisionCommand(changeId, decision), {});
      }),
    [changes],
  );

  return (
    <DataTableFrame
      title="Pricing changes"
      description={waiting === 0 ? "Every change is reviewed." : `${String(waiting)} waiting for review.`}
    >
      <DataTable source={source} columns={COLUMNS} getRowId={getChangeId} aria-label="Pricing changes" features={features} />
    </DataTableFrame>
  );
}
