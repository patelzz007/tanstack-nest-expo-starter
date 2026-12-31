// Scenario 23, Prospect Database: a CRM-sized list of made-up prospects for the filter builder, saved lists, intent
// cards and hand-over between reps. It is lazy: 50,000 rows by default and up to 100,000, each made from its own
// stream, so virtualisation and infinite scroll can read any window without making the rows before it.

import { z } from "zod";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import { companyName, sampleEmail, samplePerson, sampleTeam, type SamplePerson } from "../toolkit/sample-names";
import { MALAYSIAN_STATES } from "../toolkit/sample-places";
import { createSampleRandom, seedOf, type NonEmptyList, type SampleRandom } from "../toolkit/sample-random";
import { instantBetween, SAMPLE_AS_OF_MS, SAMPLE_WINDOW_START_MS } from "../toolkit/sample-time";
import { recordId, roundMoneyBetween, SAMPLE_CURRENCY, sumMinorUnits } from "../toolkit/sample-values";

const INDUSTRIES: NonEmptyList<
  "Retail" | "Manufacturing" | "Logistics" | "Hospitality" | "Healthcare" | "Education" | "Technology"
> = ["Retail", "Manufacturing", "Logistics", "Hospitality", "Healthcare", "Education", "Technology"];
const TITLES: NonEmptyList<string> = [
  "Operations Director",
  "Head of Finance",
  "Procurement Manager",
  "IT Manager",
  "General Manager",
  "Founder",
];
const TOPICS: NonEmptyList<string> = ["Payroll", "Inventory", "Point of sale", "Field service", "Analytics", "E-invoicing"];
/** The saved lists a prospect can be on. */
export const PROSPECT_LISTS: NonEmptyList<string> = [
  "Q1 outreach",
  "Event follow-up",
  "Partner referrals",
  "Dormant",
  "Key accounts",
];
/** The score from which a prospect counts as high intent. */
export const HIGH_INTENT_SCORE = 70;
/** The reps prospects are owned by: a fixed team, the same whatever the dataset's seed. */
export const PROSPECT_REPS: readonly SamplePerson[] = sampleTeam(createSampleRandom(seedOf("prospect-database:reps")), 12);

/** One prospect. `estimatedValue` is in sen; `lastActivityAt` is epoch ms. */
export const ProspectRowSchema = z.object({
  id: z.string(),
  company: z.string(),
  contact: z.string(),
  contactInitials: z.string().length(2),
  email: z.email(),
  title: z.string(),
  industry: z.enum(["Retail", "Manufacturing", "Logistics", "Hospitality", "Healthcare", "Education", "Technology"]),
  state: z.string(),
  employees: z.int().min(1),
  intentScore: z.int().min(0).max(100),
  intentTopic: z.string(),
  stage: z.enum(["new", "contacted", "qualified", "nurturing", "handed-over"]),
  owner: z.string(),
  lists: z.array(z.string()).max(PROSPECT_LISTS.length),
  lastActivityAt: z.int().min(SAMPLE_WINDOW_START_MS).max(SAMPLE_AS_OF_MS),
  estimatedValue: z.int().min(0),
});

/** One prospect. */
export type ProspectRow = z.output<typeof ProspectRowSchema>;

/** The prospect at `index`, from its own stream. */
function rowAt(random: SampleRandom, index: number): ProspectRow {
  const person = samplePerson(random);
  return {
    id: recordId("PRS", index + 1, 6),
    company: companyName(random),
    contact: person.fullName,
    contactInitials: person.initials,
    email: sampleEmail(person, index + 1),
    title: random.pick(TITLES),
    industry: random.pick(INDUSTRIES),
    state: random.pick(MALAYSIAN_STATES).name,
    employees: random.integer(5, 5000),
    intentScore: random.integer(0, 100),
    intentTopic: random.pick(TOPICS),
    stage: random.weighted<ProspectRow["stage"]>([
      { value: "new", weight: 5 },
      { value: "contacted", weight: 4 },
      { value: "qualified", weight: 2 },
      { value: "nurturing", weight: 2 },
      { value: "handed-over", weight: 1 },
    ]),
    owner: random.pick(PROSPECT_REPS).fullName,
    lists: random.sample(PROSPECT_LISTS, random.integer(0, 2)),
    lastActivityAt: instantBetween(random, SAMPLE_WINDOW_START_MS, SAMPLE_AS_OF_MS),
    estimatedValue: roundMoneyBetween(random, 2000, 250_000),
  };
}

/** The intent cards, over the rows they are given (the visible window). */
function kpis(rows: readonly ProspectRow[]): SampleKpiInput[] {
  const count = (low: number, high: number): number =>
    rows.filter((row): boolean => row.intentScore >= low && row.intentScore <= high).length;
  return [
    {
      id: "prospects",
      label: "Prospects",
      format: { type: "number" },
      value: { current: rows.length },
      source: { columnId: "intentScore", aggregation: "count" },
    },
    { id: "high", label: "High intent", format: { type: "number" }, value: { current: count(HIGH_INTENT_SCORE, 100) } },
    { id: "warm", label: "Warm", format: { type: "number" }, value: { current: count(40, HIGH_INTENT_SCORE - 1) } },
    { id: "cold", label: "Cold", format: { type: "number" }, value: { current: count(0, 39) } },
    {
      id: "pipeline",
      label: "Pipeline value",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      value: { current: sumMinorUnits(rows.map((row): number => row.estimatedValue)) },
      source: { columnId: "estimatedValue", aggregation: "sum" },
    },
  ];
}

/** Scenario 23's dataset. */
export const prospectDatabaseDataset = defineSampleDataset<ProspectRow>({
  scenario: {
    id: "prospect-database",
    number: "23",
    title: "Prospect Database",
    catalogue: "advanced",
    entry: "DataTable",
    preset: "crm",
  },
  mode: "lazy",
  rowSchema: ProspectRowSchema,
  rowId: (row): string => row.id,
  defaultSize: 50_000,
  maxSize: 100_000,
  columns: [
    { id: "company", header: "Company", renderer: "text", pin: "left" },
    { id: "contact", header: "Contact", renderer: "avatar" },
    { id: "email", header: "E-mail", renderer: "link" },
    { id: "title", header: "Title", renderer: "text" },
    { id: "industry", header: "Industry", renderer: "badge" },
    { id: "state", header: "State", renderer: "text" },
    { id: "employees", header: "Employees", renderer: "number", format: { type: "number" }, aggregation: "median" },
    {
      id: "intentScore",
      header: "Intent",
      renderer: "progress",
      variant: "bar",
      format: { type: "number" },
      aggregation: "average",
    },
    { id: "intentTopic", header: "Topic", renderer: "badge" },
    { id: "stage", header: "Stage", renderer: "status" },
    { id: "owner", header: "Owner", renderer: "avatar", editable: true },
    { id: "lists", header: "Lists", renderer: "badge", planned: "chips" },
    { id: "lastActivityAt", header: "Last activity", renderer: "date", format: { type: "relativeTime" } },
    {
      id: "estimatedValue",
      header: "Est. value",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
  ],
  rowAt,
  kpis,
});
