// Scenario 5, Wholesale Onboarding: 24 wholesale applications, each with the doors (outlets) it would supply as
// sub-rows, menu-driven decision and terms cells, checks that read Yes, No or N/A, a typed credit limit, and queue
// tiles. The detail sheet's four tabs read the application, `doors`, `checks` and `history`.

import { z } from "zod";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import { companyName, samplePerson } from "../toolkit/sample-names";
import { MALAYSIAN_STATES } from "../toolkit/sample-places";
import type { SampleRandom } from "../toolkit/sample-random";
import { instantBetween, SAMPLE_AS_OF_MS, DAY_MS } from "../toolkit/sample-time";
import { moneyBetween, recordId, roundMoneyBetween, SAMPLE_CURRENCY, sumMinorUnits } from "../toolkit/sample-values";

/** The public description's count of applications. */
export const WHOLESALE_APPLICATION_COUNT = 24;

const CheckSchema = z.enum(["yes", "no", "na"]);
const QueueSchema = z.enum(["New", "Credit check", "Awaiting documents", "Ready"]);
const DoorSchema = z.object({ id: z.string(), name: z.string(), state: z.string(), monthlyVolume: z.int().min(0) });
const HistorySchema = z.object({ at: z.int(), event: z.string() });

/** One application. Money is in sen; `submittedAt` is epoch ms. */
export const WholesaleApplicationRowSchema = z.object({
  id: z.string(),
  company: z.string(),
  contact: z.string(),
  channel: z.enum(["Retail chain", "Independent", "Online", "Hotel and cafe"]),
  queue: QueueSchema,
  decision: z.enum(["pending", "approved", "hold", "declined"]),
  terms: z.enum(["COD", "Net 14", "Net 30", "Net 60"]),
  requestedCredit: z.int().min(0),
  creditLimit: z.int().min(0),
  riskScore: z.int().min(0).max(100),
  checks: z.object({ registration: CheckSchema, bankReference: CheckSchema, tradeReference: CheckSchema, halal: CheckSchema }),
  submittedAt: z.int(),
  doors: z.array(DoorSchema).min(1).max(4),
  history: z.array(HistorySchema).min(1),
});

/** One application. */
export type WholesaleApplicationRow = z.output<typeof WholesaleApplicationRowSchema>;

/** A check's outcome: mostly passed, some failed, some not applicable. */
function checkOf(random: SampleRandom): z.output<typeof CheckSchema> {
  return random.weighted<z.output<typeof CheckSchema>>([
    { value: "yes", weight: 7 },
    { value: "no", weight: 2 },
    { value: "na", weight: 1 },
  ]);
}

/** The applications. */
function generate(random: SampleRandom, size: number): WholesaleApplicationRow[] {
  return Array.from({ length: size }, (_, index): WholesaleApplicationRow => {
    const id = recordId("APP", index + 1, 4);
    const state = random.pick(MALAYSIAN_STATES);
    const submittedAt = instantBetween(random, SAMPLE_AS_OF_MS - 30 * DAY_MS, SAMPLE_AS_OF_MS);
    const requestedCredit = roundMoneyBetween(random, 5000, 150_000);
    return {
      id,
      company: companyName(random),
      contact: samplePerson(random).fullName,
      channel: random.pick(WholesaleApplicationRowSchema.shape.channel.options),
      // Queues in turn, so every tile has applications.
      queue: QueueSchema.options[index % QueueSchema.options.length],
      decision: random.weighted<WholesaleApplicationRow["decision"]>([
        { value: "pending", weight: 5 },
        { value: "approved", weight: 3 },
        { value: "hold", weight: 1 },
        { value: "declined", weight: 1 },
      ]),
      terms: random.pick(WholesaleApplicationRowSchema.shape.terms.options),
      requestedCredit,
      creditLimit: Math.round((requestedCredit * random.integer(50, 100)) / 100 / 100) * 100,
      riskScore: random.integer(5, 95),
      checks: {
        registration: checkOf(random),
        bankReference: checkOf(random),
        tradeReference: checkOf(random),
        halal: checkOf(random),
      },
      submittedAt,
      doors: Array.from({ length: random.integer(1, 4) }, (_slot, door): z.output<typeof DoorSchema> => ({
        id: `${id}-D${String(door + 1)}`,
        name: `${random.pick(state.towns)} outlet ${String(door + 1)}`,
        state: state.name,
        monthlyVolume: moneyBetween(random, 2000, 40_000),
      })),
      history: [
        { at: submittedAt, event: "Application submitted" },
        { at: submittedAt + random.integer(1, 48) * 3_600_000, event: "Documents received" },
      ],
    };
  });
}

/** The queue tiles, and the credit asked for. */
function kpis(rows: readonly WholesaleApplicationRow[]): SampleKpiInput[] {
  return [
    ...QueueSchema.options.map((queue): SampleKpiInput => ({
      id: queue,
      label: queue,
      format: { type: "number" },
      value: { current: rows.filter((row): boolean => row.queue === queue).length, polarity: "neutral" },
    })),
    {
      id: "requested",
      label: "Credit requested",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      value: { current: sumMinorUnits(rows.map((row): number => row.requestedCredit)), polarity: "neutral" },
      source: { columnId: "requestedCredit", aggregation: "sum" },
    },
  ];
}

/** Scenario 5's dataset. */
export const wholesaleOnboardingDataset = defineSampleDataset<WholesaleApplicationRow>({
  scenario: {
    id: "wholesale-onboarding",
    number: "5",
    title: "Wholesale Onboarding",
    catalogue: "advanced",
    entry: "DataTable",
    preset: "reviewQueue",
  },
  mode: "eager",
  rowSchema: WholesaleApplicationRowSchema,
  rowId: (row): string => row.id,
  defaultSize: WHOLESALE_APPLICATION_COUNT,
  maxSize: 200,
  columns: [
    { id: "company", header: "Applicant", renderer: "text", pin: "left" },
    { id: "contact", header: "Contact", renderer: "avatar" },
    { id: "channel", header: "Channel", renderer: "badge" },
    { id: "queue", header: "Queue", renderer: "badge" },
    { id: "decision", header: "Decision", renderer: "status", editable: true },
    { id: "terms", header: "Terms", renderer: "badge", editable: true },
    { id: "checks", header: "Checks", renderer: "badge", planned: "check" },
    {
      id: "requestedCredit",
      header: "Requested",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    {
      id: "creditLimit",
      header: "Credit limit",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
      editable: true,
    },
    { id: "riskScore", header: "Risk", renderer: "progress", variant: "bar", format: { type: "number" } },
    { id: "submittedAt", header: "Submitted", renderer: "date", format: { type: "dateTime" } },
  ],
  generate,
  kpis,
});
