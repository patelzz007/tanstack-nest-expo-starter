// Extra scenario E1, Customer management: a CRM list with segments for quick filters, account managers, lifetime value
// and the last order, for a filter builder, saved views, bulk actions and a detail panel.

import { z } from "zod";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import { companyName, sampleEmail, samplePerson, sampleTeam } from "../toolkit/sample-names";
import { MALAYSIAN_STATES } from "../toolkit/sample-places";
import type { SampleRandom } from "../toolkit/sample-random";
import { addDays, localDateOf, SAMPLE_AS_OF_MS, SAMPLE_WINDOW_START_MS, instantBetween, DAY_MS } from "../toolkit/sample-time";
import { moneyBetween, recordId, SAMPLE_CURRENCY, sumMinorUnits } from "../toolkit/sample-values";

/** One customer. Money is in sen. */
export const CustomerRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  initials: z.string().length(2),
  email: z.email(),
  company: z.string(),
  state: z.string(),
  segment: z.enum(["Enterprise", "SME", "Consumer", "Partner"]),
  tier: z.enum(["Gold", "Silver", "Bronze"]),
  status: z.enum(["active", "at-risk", "churned"]),
  accountManager: z.string(),
  orders: z.int().min(1),
  lifetimeValue: z.int().min(0),
  lastOrderAt: z.int(),
  signedUpOn: z.iso.date(),
});

/** One customer. */
export type CustomerRow = z.output<typeof CustomerRowSchema>;

/** The customers. */
function generate(random: SampleRandom, size: number): CustomerRow[] {
  const managers = sampleTeam(random.fork("managers"), 6);
  return Array.from({ length: size }, (_, index): CustomerRow => {
    const person = samplePerson(random);
    const segment = random.weighted<CustomerRow["segment"]>([
      { value: "Enterprise", weight: 2 },
      { value: "SME", weight: 4 },
      { value: "Consumer", weight: 5 },
      { value: "Partner", weight: 1 },
    ]);
    const orders = random.integer(1, 60);
    const lifetimeValue = orders * moneyBetween(random, 80, 4000);
    return {
      id: recordId("CUS", index + 1),
      name: person.fullName,
      initials: person.initials,
      email: sampleEmail(person, index + 1),
      company: companyName(random),
      state: random.pick(MALAYSIAN_STATES).name,
      segment,
      tier: random.weighted<CustomerRow["tier"]>([
        { value: "Gold", weight: 1 },
        { value: "Silver", weight: 3 },
        { value: "Bronze", weight: 6 },
      ]),
      status: random.weighted<CustomerRow["status"]>([
        { value: "active", weight: 7 },
        { value: "at-risk", weight: 2 },
        { value: "churned", weight: 1 },
      ]),
      accountManager: random.pick(managers).fullName,
      orders,
      lifetimeValue,
      lastOrderAt: instantBetween(random, SAMPLE_AS_OF_MS - 180 * DAY_MS, SAMPLE_AS_OF_MS),
      signedUpOn: addDays(localDateOf(SAMPLE_WINDOW_START_MS), -random.integer(0, 1800)),
    };
  });
}

/** The KPI strip: customers, orders and lifetime value of the rows shown. */
function kpis(rows: readonly CustomerRow[]): SampleKpiInput[] {
  return [
    {
      id: "customers",
      label: "Customers",
      format: { type: "number" },
      value: { current: rows.length },
      source: { columnId: "orders", aggregation: "count" },
    },
    {
      id: "orders",
      label: "Orders",
      format: { type: "number" },
      value: { current: rows.reduce((sum, row): number => sum + row.orders, 0) },
      source: { columnId: "orders", aggregation: "sum" },
    },
    {
      id: "lifetimeValue",
      label: "Lifetime value",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      value: { current: sumMinorUnits(rows.map((row): number => row.lifetimeValue)) },
      source: { columnId: "lifetimeValue", aggregation: "sum" },
    },
  ];
}

/** Extra scenario E1's dataset. */
export const customerManagementDataset = defineSampleDataset<CustomerRow>({
  scenario: {
    id: "customer-management",
    number: "E1",
    title: "Customer management",
    catalogue: "extra",
    entry: "DataTable",
    preset: "crm",
  },
  mode: "eager",
  rowSchema: CustomerRowSchema,
  rowId: (row): string => row.id,
  defaultSize: 120,
  maxSize: 2000,
  columns: [
    { id: "name", header: "Customer", renderer: "avatar", pin: "left" },
    { id: "company", header: "Company", renderer: "text" },
    { id: "email", header: "E-mail", renderer: "text" },
    { id: "segment", header: "Segment", renderer: "badge" },
    { id: "tier", header: "Tier", renderer: "badge" },
    { id: "status", header: "Status", renderer: "status" },
    { id: "state", header: "State", renderer: "text" },
    { id: "accountManager", header: "Account manager", renderer: "avatar" },
    { id: "orders", header: "Orders", renderer: "number", format: { type: "number" }, aggregation: "sum" },
    {
      id: "lifetimeValue",
      header: "Lifetime value",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    { id: "lastOrderAt", header: "Last order", renderer: "date", format: { type: "relativeTime" } },
    { id: "signedUpOn", header: "Customer since", renderer: "date", format: { type: "localDate" } },
  ],
  generate,
  kpis,
});
