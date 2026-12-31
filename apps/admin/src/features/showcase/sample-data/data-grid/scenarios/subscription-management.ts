// Extra scenario E12, Subscription management: subscriptions grouped by plan, with seats, monthly recurring revenue
// (MRR, in sen: seats × the plan's seat price), the change in MRR on last month, and the renewal date. A cancelled
// subscription brings in no MRR. The totals and the KPI strip sum MRR.

import { z } from "zod";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import { companyName, sampleTeam } from "../toolkit/sample-names";
import type { SampleRandom } from "../toolkit/sample-random";
import { addDays, localDateOf, SAMPLE_AS_OF_MS } from "../toolkit/sample-time";
import { percentBetween, recordId, ringgit, SAMPLE_CURRENCY, sumMinorUnits } from "../toolkit/sample-values";

const PlanSchema = z.enum(["Starter", "Growth", "Scale", "Enterprise"]);
type Plan = z.output<typeof PlanSchema>;

/** Each plan's monthly price per seat, in sen. */
export const SUBSCRIPTION_SEAT_PRICES: Readonly<Record<Plan, number>> = {
  Starter: ringgit(29),
  Growth: ringgit(59),
  Scale: ringgit(99),
  Enterprise: ringgit(149),
};

/** One subscription. Money is in sen; `mrrChange` is the change on last month, in percent. */
export const SubscriptionRowSchema = z.object({
  id: z.string(),
  customer: z.string(),
  plan: PlanSchema,
  billing: z.enum(["monthly", "annual"]),
  status: z.enum(["active", "trialing", "past-due", "cancelled"]),
  seats: z.int().min(1),
  mrr: z.int().min(0),
  mrrChange: z.number(),
  owner: z.string(),
  startedOn: z.iso.date(),
  renewsOn: z.iso.date(),
});

/** One subscription. */
export type SubscriptionRow = z.output<typeof SubscriptionRowSchema>;

/** The subscriptions. */
function generate(random: SampleRandom, size: number): SubscriptionRow[] {
  const owners = sampleTeam(random.fork("owners"), 5);
  const today = localDateOf(SAMPLE_AS_OF_MS);
  return Array.from({ length: size }, (_, index): SubscriptionRow => {
    const plan = random.weighted<Plan>([
      { value: "Starter", weight: 5 },
      { value: "Growth", weight: 4 },
      { value: "Scale", weight: 2 },
      { value: "Enterprise", weight: 1 },
    ]);
    const status = random.weighted<SubscriptionRow["status"]>([
      { value: "active", weight: 8 },
      { value: "trialing", weight: 1 },
      { value: "past-due", weight: 1 },
      { value: "cancelled", weight: 1 },
    ]);
    const seats = random.integer(1, plan === "Enterprise" ? 400 : 60);
    return {
      id: recordId("SUB", index + 1),
      customer: companyName(random),
      plan,
      billing: random.pick<SubscriptionRow["billing"]>(["monthly", "annual"]),
      status,
      seats,
      mrr: status === "cancelled" ? 0 : seats * SUBSCRIPTION_SEAT_PRICES[plan],
      mrrChange: percentBetween(random, -20, 35),
      owner: random.pick(owners).fullName,
      startedOn: addDays(today, -random.integer(30, 1000)),
      renewsOn: addDays(today, random.integer(1, 365)),
    };
  });
}

/** The KPI strip: MRR, the annual run rate, and the active subscriptions. */
function kpis(rows: readonly SubscriptionRow[]): SampleKpiInput[] {
  const mrr = sumMinorUnits(rows.map((row): number => row.mrr));
  return [
    {
      id: "mrr",
      label: "MRR",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      value: { current: mrr },
      source: { columnId: "mrr", aggregation: "sum" },
    },
    {
      id: "arr",
      label: "Annual run rate",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      value: { current: mrr * 12 },
    },
    {
      id: "active",
      label: "Active",
      format: { type: "number" },
      value: { current: rows.filter((row): boolean => row.status === "active").length },
    },
    {
      id: "seats",
      label: "Seats",
      format: { type: "number" },
      value: { current: rows.reduce((sum, row): number => sum + row.seats, 0) },
      source: { columnId: "seats", aggregation: "sum" },
    },
  ];
}

/** Extra scenario E12's dataset. */
export const subscriptionManagementDataset = defineSampleDataset<SubscriptionRow>({
  scenario: {
    id: "subscription-management",
    number: "E12",
    title: "Subscription management",
    catalogue: "extra",
    entry: "DataTable",
    preset: "crm",
  },
  mode: "eager",
  rowSchema: SubscriptionRowSchema,
  rowId: (row): string => row.id,
  defaultSize: 150,
  maxSize: 3000,
  columns: [
    { id: "customer", header: "Customer", renderer: "text", pin: "left" },
    { id: "plan", header: "Plan", renderer: "badge" },
    { id: "billing", header: "Billing", renderer: "badge" },
    { id: "status", header: "Status", renderer: "status" },
    { id: "seats", header: "Seats", renderer: "number", format: { type: "number" }, aggregation: "sum" },
    {
      id: "mrr",
      header: "MRR",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    { id: "mrrChange", header: "MRR change", renderer: "trend", format: { type: "percentage", signDisplay: "exceptZero" } },
    { id: "owner", header: "Owner", renderer: "avatar" },
    { id: "startedOn", header: "Customer since", renderer: "date", format: { type: "localDate" } },
    { id: "renewsOn", header: "Renews", renderer: "date", format: { type: "localDate" } },
  ],
  generate,
  kpis,
});
