// Scenario 23, Prospect Database: a CRM-sized list of made-up prospects for the filter builder, saved lists, intent
// cards and hand-over between reps. Up to 100,000 rows, each made from its own stream. Every draw is in the admin
// showcase's order, so a prospect here is the prospect it showed.

import { companyName, sampleEmail, samplePerson, sampleTeam, type SamplePerson } from "./sample-names.js";
import { MALAYSIAN_STATE_NAMES } from "./sample-places.js";
import { createSampleRandom, seedOf, type NonEmptyList, type SampleRandom } from "./sample-random.js";
import { instantBetween, SAMPLE_AS_OF_MS, SAMPLE_WINDOW_START_MS } from "./sample-time.js";
import { recordId, roundMoneyBetween } from "./sample-values.js";

/** The dataset's id, also its seed text. */
export const PROSPECT_DATABASE_ID = "prospect-database";
/** The prospects a page shows when it asks for no size, and the most there are. */
export const PROSPECT_DATABASE_DEFAULT_SIZE = 50_000;
export const PROSPECT_DATABASE_MAX_SIZE = 100_000;

/** A prospect's industry. */
export type ProspectIndustry =
  | "Retail"
  | "Manufacturing"
  | "Logistics"
  | "Hospitality"
  | "Healthcare"
  | "Education"
  | "Technology";

/** How far a prospect has come. */
export type ProspectStage = "new" | "contacted" | "qualified" | "nurturing" | "handed-over";

/** One prospect. `estimatedValue` is in sen; `lastActivityAt` is epoch ms. The keys are in the admin's order. */
export type ProspectRow = {
  readonly id: string;
  readonly company: string;
  readonly contact: string;
  readonly contactInitials: string;
  readonly email: string;
  readonly title: string;
  readonly industry: ProspectIndustry;
  readonly state: string;
  readonly employees: number;
  readonly intentScore: number;
  readonly intentTopic: string;
  readonly stage: ProspectStage;
  readonly owner: string;
  readonly lists: string[];
  readonly lastActivityAt: number;
  readonly estimatedValue: number;
};

const INDUSTRIES: NonEmptyList<ProspectIndustry> = [
  "Retail",
  "Manufacturing",
  "Logistics",
  "Hospitality",
  "Healthcare",
  "Education",
  "Technology",
];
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
/** The reps prospects are owned by: a fixed team, made from its own seed. */
export const PROSPECT_REPS: readonly SamplePerson[] = sampleTeam(createSampleRandom(seedOf("prospect-database:reps")), 12);

/** The prospect at `index`, from its own stream. */
export function prospectRowAt(random: SampleRandom, index: number): ProspectRow {
  const person = samplePerson(random);
  return {
    id: recordId("PRS", index + 1, 6),
    company: companyName(random),
    contact: person.fullName,
    contactInitials: person.initials,
    email: sampleEmail(person, index + 1),
    title: random.pick(TITLES),
    industry: random.pick(INDUSTRIES),
    state: random.pick(MALAYSIAN_STATE_NAMES),
    employees: random.integer(5, 5000),
    intentScore: random.integer(0, 100),
    intentTopic: random.pick(TOPICS),
    stage: random.weighted<ProspectStage>([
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
