// Free-example data F1, Team members: the people directory most of the 34 free ReUI-style examples list (owner answer
// 4). Each member has a role in a team of a department, a market with its flag, a status, a presence, a balance in
// sen, a count of transactions and the day they joined, so one dataset serves the plain tables, the layouts, the
// column and row features, the footers and the tree of departments and teams.

import { type TeamMemberRow, TeamMemberRowSchema, type TeamMemberStatus, TeamMemberStatusSchema } from "@repo/contracts/showcase";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import { companyName, sampleEmail, sampleTeam } from "../toolkit/sample-names";
import { APAC_MARKETS, type SampleMarket } from "../toolkit/sample-places";
import type { NonEmptyList, SampleRandom, SampleWeight } from "../toolkit/sample-random";
import { DAY_MS, instantBetween, SAMPLE_AS_OF_MS, SAMPLE_WINDOW_START_MS } from "../toolkit/sample-time";
import { moneyBetween, recordId, SAMPLE_CURRENCY, sumMinorUnits } from "../toolkit/sample-values";

/** A department, its teams, the roles its members hold and what a member's bio says they look after. */
interface TeamMemberDepartment {
  readonly name: string;
  readonly teams: NonEmptyList<string>;
  readonly roles: NonEmptyList<string>;
  readonly focus: NonEmptyList<string>;
}

/** The departments, in the order the tree lists them. */
export const TEAM_MEMBER_DEPARTMENTS: NonEmptyList<TeamMemberDepartment> = [
  {
    name: "Engineering",
    teams: ["Platform", "Mobile", "Data"],
    roles: ["Software engineer", "Staff engineer", "QA engineer"],
    focus: ["the release pipeline", "the payments service", "the mobile app's offline mode", "the search index"],
  },
  {
    name: "Design",
    teams: ["Product design", "Brand"],
    roles: ["Product designer", "Researcher"],
    focus: ["the design system", "onboarding research", "the checkout flow"],
  },
  {
    name: "Sales",
    teams: ["Enterprise", "Partnerships"],
    roles: ["Account executive", "Sales manager"],
    focus: ["accounts in the Klang Valley", "regional distributors", "renewals"],
  },
  {
    name: "Operations",
    teams: ["Finance", "People"],
    roles: ["Finance officer", "People partner"],
    focus: ["month-end close", "payroll", "hiring plans"],
  },
  {
    name: "Support",
    teams: ["Customer care"],
    roles: ["Support specialist", "Support lead"],
    focus: ["the help centre", "priority tickets", "the chat queue"],
  },
];

// The row's schema is the API's (`@repo/contracts/showcase`), which serves these rows at /showcase-datasets/team-members.
export { TeamMemberRowSchema, TeamMemberStatusSchema, type TeamMemberRow, type TeamMemberStatus };

/** Malaysia, where most members are, and the other markets. */
const [HOME_MARKET, ...OTHER_MARKETS] = APAC_MARKETS;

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
      bio: `${role} in ${team}, ${department.name}. Looks after ${random.pick(department.focus)} and works with ${company}.`,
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
