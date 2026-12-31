// Scenario 17, Support Scorecard: one row per support agent with a QA ring, a CSAT bar, the reopen rate beside the
// ticket volume, first reply and resolution times against their targets, an SLA flag, a coaching suggestion, and the
// QA score by channel for the detail panel.

import { z } from "zod";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import { sampleTeam } from "../toolkit/sample-names";
import type { NonEmptyList, SampleRandom } from "../toolkit/sample-random";

const TEAMS: NonEmptyList<string> = ["Billing", "Orders", "Technical", "Partners"];
const CHANNELS: NonEmptyList<string> = ["Email", "Chat", "Phone", "Social"];
/** Coaching suggestions, keyed by what the agent most needs (ours: the public page names only "coaching"). */
const COACHING: NonEmptyList<string> = [
  "Confirm the fix before closing",
  "Use the refund macro",
  "Shorten the first reply",
  "Ask one clarifying question",
  "Escalate billing disputes sooner",
  "Keep tone notes in the ticket",
];
/** First reply target, in minutes, and resolution target, in hours (ours). */
export const SUPPORT_FIRST_REPLY_TARGET_MINUTES = 30;
export const SUPPORT_RESOLUTION_TARGET_HOURS = 24;

/** One agent. */
export const SupportScorecardRowSchema = z.object({
  id: z.string(),
  agent: z.string(),
  team: z.string(),
  qaScore: z.number().min(0).max(100),
  csat: z.number().min(0).max(100),
  tickets: z.int().positive(),
  reopenRate: z.number().min(0).max(100),
  firstReplyMinutes: z.number().positive(),
  resolutionHours: z.number().positive(),
  slaBreaches: z.int().min(0),
  sla: z.enum(["met", "breached"]),
  coaching: z.string(),
  qaByChannel: z.array(z.object({ channel: z.string(), score: z.number().min(0).max(100) })).length(CHANNELS.length),
});

/** One agent. */
export type SupportScorecardRow = z.output<typeof SupportScorecardRowSchema>;

/** The agents. */
function generate(random: SampleRandom, size: number): SupportScorecardRow[] {
  const agents = sampleTeam(random.fork("agents"), size);
  return agents.map((person, index): SupportScorecardRow => {
    const firstReplyMinutes = random.decimal(6, 52, 1);
    const resolutionHours = random.decimal(4, 40, 1);
    const late = firstReplyMinutes > SUPPORT_FIRST_REPLY_TARGET_MINUTES || resolutionHours > SUPPORT_RESOLUTION_TARGET_HOURS;
    return {
      id: `AG-${String(index + 1).padStart(3, "0")}`,
      agent: person.fullName,
      team: random.pick(TEAMS),
      qaScore: random.decimal(62, 99, 1),
      csat: random.decimal(70, 98, 1),
      tickets: random.integer(80, 640),
      reopenRate: random.decimal(1, 14, 1),
      firstReplyMinutes,
      resolutionHours,
      slaBreaches: late ? random.integer(1, 18) : 0,
      sla: late ? "breached" : "met",
      coaching: random.pick(COACHING),
      qaByChannel: CHANNELS.map((channel): SupportScorecardRow["qaByChannel"][number] => ({
        channel,
        score: random.decimal(55, 100, 1),
      })),
    };
  });
}

/** The average of a list, 0 for none. */
function averageOf(values: readonly number[]): number {
  return values.length === 0 ? 0 : values.reduce((sum, value): number => sum + value, 0) / values.length;
}

/** The strip: tickets handled, average CSAT and QA, and SLA breaches. */
function kpis(rows: readonly SupportScorecardRow[]): SampleKpiInput[] {
  return [
    {
      id: "tickets",
      label: "Tickets",
      format: { type: "number" },
      value: { current: rows.reduce((sum, row): number => sum + row.tickets, 0) },
      source: { columnId: "tickets", aggregation: "sum" },
    },
    {
      id: "csat",
      label: "CSAT",
      format: { type: "percentage" },
      value: { current: averageOf(rows.map((row): number => row.csat)), target: 90 },
      source: { columnId: "csat", aggregation: "average" },
    },
    {
      id: "qa",
      label: "QA score",
      format: { type: "number", maximumFractionDigits: 1 },
      value: { current: averageOf(rows.map((row): number => row.qaScore)), target: 85 },
      source: { columnId: "qaScore", aggregation: "average" },
    },
    {
      id: "breaches",
      label: "SLA breaches",
      format: { type: "number" },
      value: { current: rows.reduce((sum, row): number => sum + row.slaBreaches, 0), polarity: "lower" },
      source: { columnId: "slaBreaches", aggregation: "sum" },
    },
  ];
}

/** Scenario 17's dataset. */
export const supportScorecardDataset = defineSampleDataset<SupportScorecardRow>({
  scenario: {
    id: "support-scorecard",
    number: "17",
    title: "Support Scorecard",
    catalogue: "advanced",
    entry: "DataTable",
    preset: "scorecard",
  },
  mode: "eager",
  rowSchema: SupportScorecardRowSchema,
  rowId: (row): string => row.id,
  defaultSize: 32,
  maxSize: 200,
  columns: [
    { id: "agent", header: "Agent", renderer: "avatar", pin: "left" },
    { id: "team", header: "Team", renderer: "badge" },
    {
      id: "qaScore",
      header: "QA",
      renderer: "progress",
      variant: "ring",
      format: { type: "number", maximumFractionDigits: 0 },
      aggregation: "average",
    },
    { id: "csat", header: "CSAT", renderer: "bar", variant: "value", format: { type: "percentage" }, aggregation: "average" },
    { id: "reopenRate", header: "Reopened", renderer: "percentage", format: { type: "percentage" }, aggregation: "average" },
    { id: "tickets", header: "Tickets", renderer: "number", format: { type: "number" }, aggregation: "sum" },
    {
      id: "firstReplyMinutes",
      header: "First reply (min)",
      renderer: "number",
      format: { type: "number", maximumFractionDigits: 1 },
      aggregation: "median",
    },
    {
      id: "resolutionHours",
      header: "Resolution (h)",
      renderer: "number",
      format: { type: "number", maximumFractionDigits: 1 },
      aggregation: "median",
    },
    { id: "sla", header: "SLA", renderer: "badge" },
    { id: "slaBreaches", header: "Breaches", renderer: "number", format: { type: "number" }, aggregation: "sum" },
    { id: "coaching", header: "Coaching", renderer: "text" },
  ],
  generate,
  kpis,
});
