// Extra scenario E10, Compliance tracker: controls under four frameworks, each with a deadline (a local date around the
// as-of day), the evidence collected so far against what it needs, and a link to that evidence. A control is overdue
// when its deadline has passed and its evidence is not complete; the quick filter shows those.

import { z } from "zod";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import { sampleTeam } from "../toolkit/sample-names";
import type { NonEmptyList, SampleRandom } from "../toolkit/sample-random";
import { addDays, DAY_MS, instantBetween, localDateOf, SAMPLE_AS_OF_MS } from "../toolkit/sample-time";
import { percentOf, recordId } from "../toolkit/sample-values";

/** The as-of day, as a local date: a deadline before it has passed. */
export const COMPLIANCE_AS_OF_DATE = localDateOf(SAMPLE_AS_OF_MS);

const FRAMEWORKS: NonEmptyList<string> = ["ISO 27001", "PDPA 2010", "SOC 2", "PCI DSS"];
const CONTROLS: NonEmptyList<string> = [
  "Access reviews",
  "Backup restore test",
  "Vendor due diligence",
  "Incident response drill",
  "Encryption at rest",
  "Consent records",
  "Change approvals",
  "Security awareness training",
];

/** One control. `evidenceProgress` is the share of the evidence collected, in percent. */
export const ComplianceControlSchema = z.object({
  id: z.string(),
  framework: z.string(),
  control: z.string(),
  owner: z.string(),
  deadline: z.iso.date(),
  status: z.enum(["complete", "in-progress", "not-started"]),
  overdue: z.boolean(),
  evidenceCount: z.int().min(0),
  evidenceRequired: z.int().min(1),
  evidenceProgress: z.number().min(0).max(100),
  evidenceUrl: z.url(),
  lastReviewedAt: z.int().max(SAMPLE_AS_OF_MS),
});

/** One control. */
export type ComplianceControl = z.output<typeof ComplianceControlSchema>;

/** A control's status from its evidence. */
function statusOf(count: number, required: number): ComplianceControl["status"] {
  if (count === required) {
    return "complete";
  }
  return count === 0 ? "not-started" : "in-progress";
}

/** The controls. */
function generate(random: SampleRandom, size: number): ComplianceControl[] {
  const owners = sampleTeam(random.fork("owners"), 6);
  return Array.from({ length: size }, (_, index): ComplianceControl => {
    const id = recordId("CTL", index + 1, 3);
    const evidenceRequired = random.integer(1, 6);
    const evidenceCount = random.integer(0, evidenceRequired);
    const status = statusOf(evidenceCount, evidenceRequired);
    const deadline = addDays(COMPLIANCE_AS_OF_DATE, random.integer(-60, 120));
    return {
      id,
      framework: random.pick(FRAMEWORKS),
      control: random.pick(CONTROLS),
      owner: random.pick(owners).fullName,
      deadline,
      status,
      overdue: deadline < COMPLIANCE_AS_OF_DATE && status !== "complete",
      evidenceCount,
      evidenceRequired,
      evidenceProgress: percentOf(evidenceCount, evidenceRequired),
      evidenceUrl: `https://example.com/evidence/${id}`,
      lastReviewedAt: instantBetween(random, SAMPLE_AS_OF_MS - 120 * DAY_MS, SAMPLE_AS_OF_MS),
    };
  });
}

/** The KPI strip: overdue controls and the evidence collected. */
function kpis(rows: readonly ComplianceControl[]): SampleKpiInput[] {
  return [
    {
      id: "overdue",
      label: "Overdue",
      format: { type: "number" },
      value: { current: rows.filter((row): boolean => row.overdue).length, polarity: "lower" },
    },
    {
      id: "evidence",
      label: "Evidence collected",
      format: { type: "percentage" },
      value: {
        current: rows.length === 0 ? 0 : rows.reduce((sum, row): number => sum + row.evidenceProgress, 0) / rows.length,
        target: 100,
      },
      source: { columnId: "evidenceProgress", aggregation: "average" },
    },
  ];
}

/** Extra scenario E10's dataset. */
export const complianceTrackerDataset = defineSampleDataset<ComplianceControl>({
  scenario: {
    id: "compliance-tracker",
    number: "E10",
    title: "Compliance tracker",
    catalogue: "extra",
    entry: "DataTable",
    preset: "records",
  },
  mode: "eager",
  rowSchema: ComplianceControlSchema,
  rowId: (row): string => row.id,
  defaultSize: 80,
  maxSize: 800,
  columns: [
    { id: "id", header: "Control", renderer: "text", pin: "left" },
    { id: "control", header: "Title", renderer: "text" },
    { id: "framework", header: "Framework", renderer: "badge" },
    { id: "owner", header: "Owner", renderer: "avatar" },
    { id: "status", header: "Status", renderer: "status" },
    { id: "deadline", header: "Deadline", renderer: "date", format: { type: "localDate" } },
    { id: "overdue", header: "Overdue", renderer: "badge", planned: "check" },
    { id: "evidenceProgress", header: "Evidence", renderer: "progress", variant: "bar", aggregation: "average" },
    { id: "evidenceUrl", header: "Evidence folder", renderer: "link" },
    { id: "lastReviewedAt", header: "Last reviewed", renderer: "date", format: { type: "relativeTime" } },
  ],
  generate,
  kpis,
});
