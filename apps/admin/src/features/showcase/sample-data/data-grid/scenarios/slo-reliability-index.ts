// Scenario 4, SLO Reliability Index: 18 service-level objectives with a 90-day trend of the measured level, the error
// budget left (the lollipop chart in a panel reads it), and the Exhausted, At Risk and Healthy tabs. Each SLO's state
// is drawn first and its measurements are made to fit it, so every tab has SLOs and the budget always agrees with the
// state. The objective and window override recompute the budget in the consumer, from `objective` and `window`.

import { z } from "zod";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import { sampleTeam } from "../toolkit/sample-names";
import type { SampleRandom } from "../toolkit/sample-random";
import { recordId, sampleSeries } from "../toolkit/sample-values";

/** The public description's count of SLOs. */
export const SLO_COUNT = 18;
/** The days of the trend. */
export const SLO_TREND_DAYS = 90;

const StateSchema = z.enum(["exhausted", "at-risk", "healthy"]);

/** One SLO. Levels are percentages (99.95 is 99.95 %); the budget left is a percentage of the budget. */
export const SloRowSchema = z.object({
  id: z.string(),
  service: z.string(),
  name: z.string(),
  owner: z.string(),
  objective: z.number().min(90).max(100),
  window: z.enum(["7d", "28d", "30d", "90d"]),
  level: z.number().min(0).max(100),
  dailyLevels: z.array(z.number().min(0).max(100)).length(SLO_TREND_DAYS),
  budgetLeft: z.number().min(0).max(100),
  state: StateSchema,
  muted: z.boolean(),
});

/** One SLO. */
export type SloRow = z.output<typeof SloRowSchema>;

const SERVICES = ["Checkout", "Payments", "Search", "Catalogue", "Auth", "Notifications"];
const INDICATORS = ["availability", "p95 latency under 300 ms", "successful writes"];
/** One SLO's service and what it measures. */
interface SloName {
  readonly service: string;
  readonly indicator: string;
}
/** Every service with every indicator: 18 names, one for each SLO. */
const SLO_NAMES: readonly SloName[] = SERVICES.flatMap((service): SloName[] =>
  INDICATORS.map((indicator): SloName => ({ service, indicator })),
);
/** How the states are spread over the 18 SLOs: 3 exhausted, 5 at risk, the rest healthy. */
const STATE_PLAN: readonly z.output<typeof StateSchema>[] = [
  ...Array.from({ length: 3 }, (): z.output<typeof StateSchema> => "exhausted"),
  ...Array.from({ length: 5 }, (): z.output<typeof StateSchema> => "at-risk"),
  ...Array.from({ length: SLO_COUNT - 8 }, (): z.output<typeof StateSchema> => "healthy"),
];

/** The budget left for a state: none when exhausted, under a quarter at risk, the rest healthy. */
function budgetFor(random: SampleRandom, state: z.output<typeof StateSchema>): number {
  switch (state) {
    case "exhausted":
      return 0;
    case "at-risk":
      return random.decimal(1, 24.9, 1);
    case "healthy":
      return random.decimal(25, 100, 1);
  }
}

/** The 18 SLOs, the states in a seeded order. */
function generate(random: SampleRandom, size: number): SloRow[] {
  const owners = sampleTeam(random.fork("owners"), 5);
  const states = random.sample(STATE_PLAN, STATE_PLAN.length);
  // Each SLO takes a name no other has, after its own service, so a row's menu and panel are named apart.
  const taken = new Set<SloName>();
  return states.slice(0, size).map((state, index): SloRow => {
    const picked = random.pick(SLO_NAMES.filter((name): boolean => !taken.has(name)));
    taken.add(picked);
    const { service, indicator } = picked;
    const objective = random.pick([99, 99.5, 99.9, 99.95]);
    const budget = 100 - objective;
    const budgetLeft = budgetFor(random, state);
    // An exhausted SLO has burned past its budget: up to 60 % more errors than allowed.
    const errorRate = state === "exhausted" ? budget * random.decimal(1, 1.6, 3) : budget * (1 - budgetLeft / 100);
    const level = Math.round((100 - errorRate) * 1000) / 1000;
    return {
      id: recordId("SLO", index + 1, 3),
      service,
      name: `${service} ${indicator}`,
      owner: random.pick(owners).fullName,
      objective,
      window: random.pick(SloRowSchema.shape.window.options),
      level,
      dailyLevels: sampleSeries(random, {
        length: SLO_TREND_DAYS,
        start: level,
        volatility: budget,
        min: 95,
        max: 100,
        decimals: 3,
      }),
      budgetLeft,
      state,
      muted: random.chance(0.15),
    };
  });
}

/** The tabs' counts: SLOs in each state. */
function kpis(rows: readonly SloRow[]): SampleKpiInput[] {
  const count = (state: z.output<typeof StateSchema>): number => rows.filter((row): boolean => row.state === state).length;
  return [
    {
      id: "slos",
      label: "SLOs",
      format: { type: "number" },
      value: { current: rows.length, polarity: "neutral" },
      source: { columnId: "objective", aggregation: "count" },
    },
    {
      id: "exhausted",
      label: "Exhausted",
      format: { type: "number" },
      value: { current: count("exhausted"), polarity: "lower" },
    },
    { id: "at-risk", label: "At risk", format: { type: "number" }, value: { current: count("at-risk"), polarity: "lower" } },
    { id: "healthy", label: "Healthy", format: { type: "number" }, value: { current: count("healthy") } },
  ];
}

/** Scenario 4's dataset. */
export const sloReliabilityIndexDataset = defineSampleDataset<SloRow>({
  scenario: {
    id: "slo-reliability-index",
    number: "4",
    title: "SLO Reliability Index",
    catalogue: "advanced",
    entry: "DataTable",
    preset: "scorecard",
  },
  mode: "eager",
  rowSchema: SloRowSchema,
  rowId: (row): string => row.id,
  defaultSize: SLO_COUNT,
  maxSize: SLO_COUNT,
  columns: [
    { id: "name", header: "SLO", renderer: "text", pin: "left" },
    { id: "service", header: "Service", renderer: "badge" },
    { id: "owner", header: "Owner", renderer: "avatar" },
    {
      id: "objective",
      header: "Objective",
      renderer: "percentage",
      format: { type: "percentage", maximumFractionDigits: 2 },
      editable: true,
    },
    { id: "window", header: "Window", renderer: "badge", editable: true },
    { id: "level", header: "Measured", renderer: "percentage", format: { type: "percentage", maximumFractionDigits: 3 } },
    { id: "dailyLevels", header: "90 days", renderer: "sparkline", variant: "line" },
    {
      id: "budgetLeft",
      header: "Budget left",
      renderer: "progress",
      variant: "gauge",
      format: { type: "percentage" },
    },
    { id: "state", header: "State", renderer: "status" },
  ],
  generate,
  kpis,
});
