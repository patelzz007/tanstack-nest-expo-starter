// Extra scenario E11, Agent monitoring: runs of background agents with their state, duration in milliseconds, an
// activity series for a sparkline and the last heartbeat. A running agent whose last heartbeat is older than
// `AGENT_STALE_AFTER_MS` is stale, which the stale indicator shows after a refresh from the data source.

import { z } from "zod";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import { brandName } from "../toolkit/sample-names";
import type { NonEmptyList, SampleRandom } from "../toolkit/sample-random";
import { DAY_MS, instantBetween, MINUTE_MS, SAMPLE_AS_OF_MS } from "../toolkit/sample-time";
import { recordId, sampleSeries } from "../toolkit/sample-values";

/** A running agent is stale after five minutes without a heartbeat. */
export const AGENT_STALE_AFTER_MS = 5 * MINUTE_MS;
/** The points of the activity sparkline: one per five minutes of the last two hours. */
export const AGENT_ACTIVITY_POINTS = 24;

const TASKS: NonEmptyList<string> = [
  "Reconcile payments",
  "Sync stock levels",
  "Summarise support tickets",
  "Price watch",
  "Invoice reminders",
  "Catalogue enrichment",
];

const AgentStateSchema = z.enum(["queued", "running", "succeeded", "failed", "cancelled"]);
type AgentState = z.output<typeof AgentStateSchema>;

/** One run. Instants are epoch ms; `durationMs` is how long it has run, or ran. */
export const AgentRunSchema = z.object({
  id: z.string(),
  agent: z.string(),
  task: z.string(),
  state: AgentStateSchema,
  startedAt: z.int().max(SAMPLE_AS_OF_MS),
  durationMs: z.int().min(0),
  lastHeartbeatAt: z.int().max(SAMPLE_AS_OF_MS),
  stale: z.boolean(),
  activity: z.array(z.int().min(0)).length(AGENT_ACTIVITY_POINTS),
  steps: z.int().min(0),
});

/** One run. */
export type AgentRun = z.output<typeof AgentRunSchema>;

/** When a run started, how long it took and its last heartbeat. */
function timingOf(random: SampleRandom, state: AgentState): Pick<AgentRun, "startedAt" | "durationMs" | "lastHeartbeatAt"> {
  if (state === "running") {
    const startedAt = instantBetween(random, SAMPLE_AS_OF_MS - 6 * 60 * MINUTE_MS, SAMPLE_AS_OF_MS - MINUTE_MS);
    return {
      startedAt,
      durationMs: SAMPLE_AS_OF_MS - startedAt,
      lastHeartbeatAt: SAMPLE_AS_OF_MS - random.integer(0, 15 * MINUTE_MS),
    };
  }
  const startedAt = instantBetween(random, SAMPLE_AS_OF_MS - 2 * DAY_MS, SAMPLE_AS_OF_MS - 60 * MINUTE_MS);
  const durationMs = state === "queued" ? 0 : random.integer(800, 45 * MINUTE_MS);
  return { startedAt, durationMs, lastHeartbeatAt: startedAt + durationMs };
}

/** The runs. */
function generate(random: SampleRandom, size: number): AgentRun[] {
  const agents = Array.from({ length: 8 }, (): string => `${brandName(random)}-agent`);
  return Array.from({ length: size }, (_, index): AgentRun => {
    const state = random.weighted<AgentState>([
      { value: "queued", weight: 1 },
      { value: "running", weight: 4 },
      { value: "succeeded", weight: 6 },
      { value: "failed", weight: 2 },
      { value: "cancelled", weight: 1 },
    ]);
    const timing = timingOf(random, state);
    const activity = sampleSeries(random, {
      length: AGENT_ACTIVITY_POINTS,
      start: random.integer(0, 30),
      volatility: 6,
      min: 0,
      decimals: 0,
    });
    return {
      id: recordId("RUN", index + 1),
      agent: random.pick(agents),
      task: random.pick(TASKS),
      state,
      ...timing,
      stale: state === "running" && SAMPLE_AS_OF_MS - timing.lastHeartbeatAt > AGENT_STALE_AFTER_MS,
      activity,
      steps: activity.reduce((sum, value): number => sum + value, 0),
    };
  });
}

/** The KPI strip: running, stale and failed runs, and the mean duration. */
function kpis(rows: readonly AgentRun[]): SampleKpiInput[] {
  const count = (state: AgentState): number => rows.filter((row): boolean => row.state === state).length;
  return [
    { id: "running", label: "Running", format: { type: "number" }, value: { current: count("running") } },
    {
      id: "stale",
      label: "Stale",
      format: { type: "number" },
      value: { current: rows.filter((row): boolean => row.stale).length, polarity: "lower" },
    },
    { id: "failed", label: "Failed", format: { type: "number" }, value: { current: count("failed"), polarity: "lower" } },
    {
      id: "duration",
      // In minutes to a tenth (62.6, not 3,757,900 ms). It is no longer the column's own average, so it names no source.
      label: "Mean duration (min)",
      format: { type: "number", maximumFractionDigits: 1 },
      value: {
        current: rows.length === 0 ? 0 : rows.reduce((sum, row): number => sum + row.durationMs, 0) / rows.length / MINUTE_MS,
        polarity: "lower",
      },
    },
  ];
}

/** Extra scenario E11's dataset. */
export const agentMonitoringDataset = defineSampleDataset<AgentRun>({
  scenario: {
    id: "agent-monitoring",
    number: "E11",
    title: "Agent monitoring",
    catalogue: "extra",
    entry: "DataTable",
    preset: "analytics",
  },
  mode: "eager",
  rowSchema: AgentRunSchema,
  rowId: (row): string => row.id,
  defaultSize: 200,
  maxSize: 5000,
  columns: [
    { id: "agent", header: "Agent", renderer: "text", pin: "left" },
    { id: "task", header: "Task", renderer: "text" },
    { id: "state", header: "State", renderer: "status" },
    { id: "durationMs", header: "Duration (ms)", renderer: "number", format: { type: "number" }, aggregation: "average" },
    { id: "activity", header: "Activity, 2 hours", renderer: "sparkline", variant: "bars" },
    { id: "steps", header: "Steps", renderer: "number", format: { type: "number" }, aggregation: "sum" },
    { id: "startedAt", header: "Started", renderer: "date", format: { type: "dateTime" } },
    { id: "lastHeartbeatAt", header: "Last heartbeat", renderer: "date", format: { type: "relativeTime" } },
    { id: "stale", header: "Stale", renderer: "check" },
  ],
  generate,
  kpis,
});
