// Extra scenario E12, Subscription management (PRESETS.md): subscriptions grouped by plan, each plan's MRR and seats
// summed exactly, the grand total under the table, and the key figures (MRR, the annual run rate, active subscriptions
// and seats) above it. Renewals and the MRR change on last month read at a glance. The filter builder narrows the
// subscriptions by plan, status, billing, seats and owner, and the plans and the grand total follow; "Export" writes
// the plans as shown (their totals and the grand total, from the API) as CSV or an Excel workbook, and the API writes
// every matching subscription as CSV or an Excel workbook.

import { type SubscriptionRow, SubscriptionRowSchema } from "@repo/contracts/showcase";
import {
  aggregation,
  analyticsCell,
  DataTable,
  filterBuilder,
  filtering,
  grouping,
  totals,
  type DataTableColumnDef,
  type DataTableFeature,
} from "@repo/ui/components/data-table";
import { cellRenderer, type StatusCellOption } from "@repo/ui/components/data-table-cells/data-table-cells";
import * as React from "react";

import {
  type ShowcaseDatasetExport,
  useShowcaseDatasetAnalytics,
  useShowcaseDatasetExport,
  useShowcaseDatasetValues,
} from "@/features/showcase/application/showcase-dataset-source";

import { EXTRA_CURRENCY, ExtraScenario, firstGroupOpen, useExtraKpis } from "./data-table-extra-shared";

/** The dataset the subscriptions come from. */
export const SUBSCRIPTIONS_DATASET = "subscription-management";
import { exportingTo, type ExampleExportProps } from "./data-table-scenario-parts";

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

const money = analyticsCell(cellRenderer<SubscriptionRow, "currency">("currency", { currency: EXTRA_CURRENCY }));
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

/** The headings of the columns in the API's file, by field, as the table names them. */
const EXPORT_HEADERS: ReadonlyMap<string, string> = new Map([
  ["customer", "Customer"],
  ["plan", "Plan"],
  ["billing", "Billing"],
  ["status", "Status"],
  ["seats", "Seats"],
  ["mrr", "MRR"],
  ["mrrChange", "MRR change"],
  ["owner", "Owner"],
  ["startedOn", "Customer since"],
  ["renewsOn", "Renews"],
]);

/** The plans, from the smallest to the largest. */
const PLANS = ["Starter", "Growth", "Scale", "Enterprise"].map((plan) => ({ value: plan, label: plan }));

/**
 * The plans as sections with their exact MRR and seats, the grand total, the filter builder over the subscriptions,
 * and the Export menu (every matching subscription through the API's CSV or Excel file), saving to `exportSink` when one is given.
 */
function subscriptionFeatures(
  exportSink: ExampleExportProps["exportSink"],
  serverExport: ShowcaseDatasetExport,
): readonly DataTableFeature[] {
  return [
    grouping({ columns: ["plan", "billing", "status", "owner"], defaultExpanded: false }),
    aggregation({
      measures: [
        { column: "mrr", kind: "money", currency: EXTRA_CURRENCY, aggregations: ["sum"] },
        { column: "seats", aggregations: ["sum"] },
      ],
    }),
    totals({ subtotals: "header" }),
    filtering(),
    // TODO(#51 follow-up): filterBuilder() has no money kind that reads a typed amount in ringgit against sen, so MRR
    // cannot be filtered on yet.
    filterBuilder({
      columns: {
        plan: { kind: "enum", options: PLANS },
        status: { kind: "enum", options: SUBSCRIPTION_STATUSES },
        billing: {
          kind: "enum",
          options: [
            { value: "monthly", label: "Monthly" },
            { value: "annual", label: "Annual" },
          ],
        },
        seats: { kind: "number" },
        owner: { kind: "text" },
      },
    }),
    exportingTo(exportSink, { title: "Subscriptions", formats: ["csv", "xlsx"], serverExport, serverFormats: ["csv", "xlsx"] }),
  ];
}

/**
 * Extra scenario E12: subscriptions by plan, with exact MRR and seat subtotals and the key billing figures; a filter
 * builder and an Export menu above them.
 */
export function DataTableExtraE12Example({ exportSink }: ExampleExportProps = {}): React.JSX.Element {
  // The API groups and totals the subscriptions (QUERY /showcase-datasets/:id/analytics); the table draws its answer.
  const subscriptions = useShowcaseDatasetAnalytics(SUBSCRIPTIONS_DATASET, SubscriptionRowSchema);
  const serverExport = useShowcaseDatasetExport(SUBSCRIPTIONS_DATASET, EXPORT_HEADERS);
  const kpis = useExtraKpis(SUBSCRIPTIONS_DATASET);
  const [features] = React.useState((): readonly DataTableFeature[] => subscriptionFeatures(exportSink, serverExport));
  /** The plan that sorts first starts open; the others are a click away. */
  const firstPlanOpen = firstGroupOpen(useShowcaseDatasetValues(SUBSCRIPTIONS_DATASET, "plan"));
  return (
    <ExtraScenario kpis={kpis} kpiLabel="Key figures of every subscription">
      <DataTable
        analyticsSource={subscriptions}
        columns={COLUMNS}
        getRowId={(row): string => row.id}
        aria-label="Subscriptions"
        features={features}
        initialAnalyticsState={{ grouping: [{ column: "plan" }], groupExpansion: firstPlanOpen }}
        maxHeight={560}
      />
    </ExtraScenario>
  );
}
