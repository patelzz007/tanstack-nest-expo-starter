// Free-example data F1, Team members: the people directory most of the 34 free ReUI-style examples list (owner answer
// 4). Each member has a role in a team of a department, a market with its flag, a status, a presence, a balance in
// sen, a count of transactions and the day they joined, so one dataset serves the plain tables, the layouts, the
// column and row features, the footers and the tree of departments and teams.

import { z } from "zod";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import { companyName, sampleEmail, sampleTeam } from "../toolkit/sample-names";
import { APAC_MARKETS, type SampleMarket } from "../toolkit/sample-places";
import type { NonEmptyList, SampleRandom, SampleWeight } from "../toolkit/sample-random";
import { DAY_MS, instantBetween, SAMPLE_AS_OF_MS, SAMPLE_WINDOW_START_MS } from "../toolkit/sample-time";
import { moneyBetween, recordId, SAMPLE_CURRENCY, sumMinorUnits } from "../toolkit/sample-values";

/** A department, its teams and the roles its members hold. */
interface TeamMemberDepartment {
  readonly name: string;
  readonly teams: NonEmptyList<string>;
  readonly roles: NonEmptyList<string>;
}

/** The departments, in the order the tree lists them. */
export const TEAM_MEMBER_DEPARTMENTS: NonEmptyList<TeamMemberDepartment> = [
  { name: "Engineering", teams: ["Platform", "Mobile", "Data"], roles: ["Software engineer", "Staff engineer", "QA engineer"] },
  { name: "Design", teams: ["Product design", "Brand"], roles: ["Product designer", "Researcher"] },
  { name: "Sales", teams: ["Enterprise", "Partnerships"], roles: ["Account executive", "Sales manager"] },
  { name: "Operations", teams: ["Finance", "People"], roles: ["Finance officer", "People partner"] },
  { name: "Support", teams: ["Customer care"], roles: ["Support specialist", "Support lead"] },
];

/** A member's standing in the directory. */
export const TeamMemberStatusSchema = z.enum(["active", "pending", "inactive", "blocked"]);

/** A member's standing. */
export type TeamMemberStatus = z.output<typeof TeamMemberStatusSchema>;

/** Malaysia, where most members are, and the other markets. */
const [HOME_MARKET, ...OTHER_MARKETS] = APAC_MARKETS;

/** One member. The balance is in sen; `joinedAt` and `lastActiveAt` are epoch milliseconds. */
export const TeamMemberRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  initials: z.string().length(2),
  email: z.email(),
  company: z.string(),
  department: z.string(),
  team: z.string(),
  role: z.string(),
  country: z.string(),
  countryCode: z.string().length(2),
  flag: z.string().min(1),
  status: TeamMemberStatusSchema,
  presence: z.enum(["online", "away", "offline"]),
  balance: z.int().min(0),
  transactions: z.int().min(0),
  joinedAt: z.int().min(SAMPLE_WINDOW_START_MS - 5 * 365 * DAY_MS),
  lastActiveAt: z.int().max(SAMPLE_AS_OF_MS),
  bio: z.string().min(1),
});

/** One member. */
export type TeamMemberRow = z.output<typeof TeamMemberRowSchema>;

/** What a member's bio says they look after, by department. */
const FOCUS: ReadonlyMap<string, NonEmptyList<string>> = new Map<string, NonEmptyList<string>>([
  ["Engineering", ["the release pipeline", "the payments service", "the mobile app's offline mode", "the search index"]],
  ["Design", ["the design system", "onboarding research", "the checkout flow"]],
  ["Sales", ["accounts in the Klang Valley", "regional distributors", "renewals"]],
  ["Operations", ["month-end close", "payroll", "hiring plans"]],
  ["Support", ["the help centre", "priority tickets", "the chat queue"]],
]);

/** The members: a directory of made-up people, each in one team of one department. */
function generate(random: SampleRandom, size: number): TeamMemberRow[] {
  const people = sampleTeam(random.fork("people"), size);
  return people.map((person, index): TeamMemberRow => {
    const department = random.pick(TEAM_MEMBER_DEPARTMENTS);
    const team = random.pick(department.teams);
    const role = random.pick(department.roles);
    const company = companyName(random);
    const market = random.weighted([
      { value: HOME_MARKET, weight: 6 },
      ...OTHER_MARKETS.map((value): SampleWeight<SampleMarket> => ({ value, weight: 1 })),
    ]);
    const joinedAt = instantBetween(random, SAMPLE_WINDOW_START_MS - 5 * 365 * DAY_MS, SAMPLE_AS_OF_MS - 30 * DAY_MS);
    return {
      id: recordId("MEM", index + 1, 4),
      name: person.fullName,
      initials: person.initials,
      email: sampleEmail(person, index + 1),
      company,
      department: department.name,
      team,
      role,
      country: market.name,
      countryCode: market.iso2,
      flag: market.flag,
      status: random.weighted<TeamMemberStatus>([
        { value: "active", weight: 7 },
        { value: "pending", weight: 2 },
        { value: "inactive", weight: 2 },
        { value: "blocked", weight: 1 },
      ]),
      presence: random.weighted<TeamMemberRow["presence"]>([
        { value: "online", weight: 3 },
        { value: "away", weight: 2 },
        { value: "offline", weight: 3 },
      ]),
      balance: moneyBetween(random, 150, 48_000),
      transactions: random.integer(0, 420),
      joinedAt,
      lastActiveAt: instantBetween(random, Math.max(joinedAt, SAMPLE_AS_OF_MS - 60 * DAY_MS), SAMPLE_AS_OF_MS),
      bio: `${role} in ${team}, ${department.name}. Looks after ${random.pick(FOCUS.get(department.name) ?? ["the team's backlog"])} and works with ${company}.`,
    };
  });
}

/** The KPI strip: members, active members and the balance of the rows shown. */
function kpis(rows: readonly TeamMemberRow[]): SampleKpiInput[] {
  return [
    {
      id: "members",
      label: "Members",
      format: { type: "number" },
      value: { current: rows.length },
      source: { columnId: "transactions", aggregation: "count" },
    },
    {
      id: "active",
      label: "Active",
      format: { type: "number" },
      value: { current: rows.filter((row): boolean => row.status === "active").length },
    },
    {
      id: "balance",
      label: "Balance",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      value: { current: sumMinorUnits(rows.map((row): number => row.balance)) },
      source: { columnId: "balance", aggregation: "sum" },
    },
  ];
}

/** Free-example data F1's dataset. */
export const teamMembersDataset = defineSampleDataset<TeamMemberRow>({
  scenario: {
    id: "team-members",
    number: "F1",
    title: "Team members",
    catalogue: "free",
    entry: "DataTable",
    preset: "records",
  },
  mode: "eager",
  rowSchema: TeamMemberRowSchema,
  rowId: (row): string => row.id,
  defaultSize: 60,
  maxSize: 2000,
  columns: [
    { id: "name", header: "Member", renderer: "avatar", pin: "left" },
    { id: "email", header: "E-mail", renderer: "link" },
    { id: "role", header: "Role", renderer: "text" },
    { id: "team", header: "Team", renderer: "text" },
    { id: "country", header: "Country", renderer: "text" },
    { id: "status", header: "Status", renderer: "status" },
    {
      id: "balance",
      header: "Balance",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    { id: "transactions", header: "Transactions", renderer: "number", format: { type: "number" }, aggregation: "average" },
    { id: "joinedAt", header: "Joined", renderer: "date", format: { type: "date" } },
    { id: "lastActiveAt", header: "Last active", renderer: "date", format: { type: "relativeTime" } },
  ],
  generate,
  kpis,
});
