// Extra scenario E12, Subscription management (PRESETS.md): subscriptions grouped by plan, each plan's MRR and seats
// summed exactly, the grand total under the table, and the key figures (MRR, the annual run rate, active subscriptions
// and seats) above it. Renewals and the MRR change on last month read at a glance.

import { aggregation, analyticsCell, DataTable, grouping, totals, type DataTableColumnDef } from "@repo/ui/components/data-table";
import { cellRenderer, type StatusCellOption } from "@repo/ui/components/data-table-cells/data-table-cells";
import * as React from "react";

import { SAMPLE_CURRENCY, subscriptionManagementDataset, type SubscriptionRow } from "@/features/showcase/sample-data/data-grid";

import { ExtraScenario, firstGroupOpen } from "./data-table-extra-shared";

/** A subscription's statuses, with their words and tones. */
export const SUBSCRIPTION_STATUSES: readonly StatusCellOption[] = [
  { value: "active", label: "Active", tone: "success" },
  { value: "trialing", label: "Trialing", tone: "info" },
  { value: "past-due", label: "Past due", tone: "warning" },
  { value: "cancelled", label: "Cancelled", tone: "muted" },
];

/** The badge of each plan, from the smallest to the largest. */
export function planVariantOf(plan: SubscriptionRow["plan"]): "secondary" | "blue" | "violet" | "teal" {
  switch (plan) {
    case "Starter":
      return "secondary";
    case "Growth":
      return "blue";
    case "Scale":
      return "violet";
    case "Enterprise":
      return "teal";
  }
}

/** A billing period's words. */
export function billingLabelOf(row: SubscriptionRow): string {
  return row.billing === "annual" ? "Annual" : "Monthly";
}

const money = analyticsCell(cellRenderer<SubscriptionRow, "currency">("currency", { currency: SAMPLE_CURRENCY }));
const localDate = analyticsCell(cellRenderer<SubscriptionRow, "date">("date", { dateOnly: true }));

const COLUMNS: readonly DataTableColumnDef<SubscriptionRow>[] = [
  { accessorKey: "customer", header: "Customer" },
  {
    accessorKey: "plan",
    header: "Plan",
    cell: analyticsCell(cellRenderer<SubscriptionRow, "badge">("badge", { variantFor: (row) => planVariantOf(row.plan) })),
  },
  {
    accessorKey: "billing",
    header: "Billing",
    cell: analyticsCell(cellRenderer<SubscriptionRow, "badge">("badge", { variant: "outline", labelFor: billingLabelOf })),
  },
  {
    accessorKey: "status",
    header: "Status",
    cell: analyticsCell(cellRenderer<SubscriptionRow, "status">("status", { options: SUBSCRIPTION_STATUSES })),
  },
  {
    accessorKey: "seats",
    header: "Seats",
    meta: { align: "end" },
    cell: analyticsCell(cellRenderer<SubscriptionRow, "number">("number", {})),
  },
  { accessorKey: "mrr", header: "MRR", meta: { align: "end" }, cell: money },
  {
    accessorKey: "mrrChange",
    header: "MRR change",
    meta: { align: "end" },
    cell: analyticsCell(cellRenderer<SubscriptionRow, "trend">("trend", { unit: "percent" })),
  },
  {
    accessorKey: "owner",
    header: "Owner",
    cell: analyticsCell(cellRenderer<SubscriptionRow, "avatar">("avatar", {})),
  },
  { accessorKey: "startedOn", header: "Customer since", cell: localDate },
  { accessorKey: "renewsOn", header: "Renews", cell: localDate },
];

// TODO(#51 wiring): filterBuilder() joins this list, so a reader narrows the subscriptions by plan, status and MRR.
// TODO(#51 wiring): exporting() joins this list, for the subscriptions and their plan totals as CSV or XLSX.
const FEATURES = [
  grouping({ columns: ["plan", "billing", "status", "owner"], defaultExpanded: false }),
  aggregation({
    measures: [
      { column: "mrr", kind: "money", currency: SAMPLE_CURRENCY, aggregations: ["sum"] },
      { column: "seats", aggregations: ["sum"] },
    ],
  }),
  totals({ subtotals: "header" }),
];

const SUBSCRIPTIONS: readonly SubscriptionRow[] = subscriptionManagementDataset.rows().toArray();
/** The plan that sorts first starts open; the others are a click away. */
const FIRST_PLAN_OPEN = firstGroupOpen(SUBSCRIPTIONS.map((subscription): string => subscription.plan));
const KPIS = subscriptionManagementDataset.kpis(SUBSCRIPTIONS);

/** Extra scenario E12: subscriptions by plan, with exact MRR and seat subtotals and the key billing figures. */
export function DataTableExtraE12Example(): React.JSX.Element {
  return (
    <ExtraScenario kpis={KPIS} kpiLabel="Key figures of every subscription">
      <DataTable
        data={SUBSCRIPTIONS}
        columns={COLUMNS}
        getRowId={(row): string => row.id}
        aria-label="Subscriptions"
        features={FEATURES}
        initialAnalyticsState={{ grouping: [{ column: "plan" }], groupExpansion: FIRST_PLAN_OPEN }}
        maxHeight={560}
      />
    </ExtraScenario>
  );
}
