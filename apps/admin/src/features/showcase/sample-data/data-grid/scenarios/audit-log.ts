// Extra scenario E7, Audit log: 100,000 events made on demand (infinite scroll over cursor pages, virtualisation),
// newest first. Row `i` falls in its own slot of the sample year, `AUDIT_LOG_SLOT_MS` wide, counted back from the
// as-of moment, so the log is in strict chronological order (to the millisecond) and any row can be made alone. The
// actors are a fixed team, made from their own seed, so every row's actor is one of the same 24 people; addresses come
// only from the documentation ranges of RFC 5737.

import { z } from "zod";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import { sampleEmail, sampleTeam, type SamplePerson } from "../toolkit/sample-names";
import { createSampleRandom, seedOf, type NonEmptyList, type SampleRandom } from "../toolkit/sample-random";
import { SAMPLE_AS_OF_MS, SAMPLE_WINDOW_END_MS, SAMPLE_WINDOW_START_MS } from "../toolkit/sample-time";
import { recordId } from "../toolkit/sample-values";

/** The most events the log holds. */
export const AUDIT_LOG_SIZE = 100_000;
/** The width of each event's slot: the sample year split into `AUDIT_LOG_SIZE` slots. */
export const AUDIT_LOG_SLOT_MS = Math.floor((SAMPLE_WINDOW_END_MS - SAMPLE_WINDOW_START_MS) / AUDIT_LOG_SIZE);

/** The people who act, the same for every seed and every row. */
export const AUDIT_LOG_TEAM: readonly SamplePerson[] = sampleTeam(createSampleRandom(seedOf("audit-log:team")), 24);
/** Each team member with their place in the team (from 1), which their e-mail address carries. */
const TEAM_MEMBERS: readonly { readonly person: SamplePerson; readonly serial: number }[] = AUDIT_LOG_TEAM.map(
  (person, index) => ({ person, serial: index + 1 }),
);
/** Services that act on their own. */
const SERVICES: NonEmptyList<string> = ["billing-worker", "nightly-sync", "report-scheduler", "import-runner"];
/** RFC 5737's documentation ranges: addresses that never belong to anyone. */
const DOCUMENTATION_RANGES: NonEmptyList<string> = ["192.0.2", "198.51.100", "203.0.113"];
const ENTITY_PREFIXES: Readonly<Record<AuditEvent["entityType"], string>> = {
  invoice: "INV",
  customer: "CUS",
  order: "SO",
  user: "USR",
  role: "ROL",
  report: "RPT",
};

/** One event. `at` is epoch ms, to the millisecond. */
export const AuditEventSchema = z.object({
  id: z.string(),
  at: z.int().min(SAMPLE_WINDOW_START_MS).max(SAMPLE_AS_OF_MS),
  actorKind: z.enum(["user", "service"]),
  actor: z.string(),
  actorEmail: z.email().nullable(),
  action: z.enum(["create", "update", "delete", "sign-in", "sign-out", "export", "permission-change"]),
  entityType: z.enum(["invoice", "customer", "order", "user", "role", "report"]),
  entityId: z.string(),
  result: z.enum(["success", "failure", "denied"]),
  ipAddress: z.ipv4(),
});

/** One event. */
export type AuditEvent = z.output<typeof AuditEventSchema>;

/** Who acted: one of the team (with an address) or a service (without). */
function actorOf(random: SampleRandom): Pick<AuditEvent, "actorKind" | "actor" | "actorEmail"> {
  if (random.chance(0.15)) {
    return { actorKind: "service", actor: random.pick(SERVICES), actorEmail: null };
  }
  // The same draw as an index into the team (`pick` takes one integer over the list), so the rows do not change.
  const { person, serial } = random.pick(TEAM_MEMBERS);
  return { actorKind: "user", actor: person.fullName, actorEmail: sampleEmail(person, serial) };
}

/** Event `index`: inside its own slot, so a later index is always an earlier instant. */
function eventAt(random: SampleRandom, index: number): AuditEvent {
  const entityType = random.pick<AuditEvent["entityType"]>(["invoice", "customer", "order", "user", "role", "report"]);
  return {
    id: recordId("EVT", index + 1, 7),
    at: SAMPLE_AS_OF_MS - index * AUDIT_LOG_SLOT_MS - random.integer(1, AUDIT_LOG_SLOT_MS - 1),
    ...actorOf(random),
    action: random.weighted<AuditEvent["action"]>([
      { value: "create", weight: 3 },
      { value: "update", weight: 6 },
      { value: "delete", weight: 1 },
      { value: "sign-in", weight: 4 },
      { value: "sign-out", weight: 2 },
      { value: "export", weight: 1 },
      { value: "permission-change", weight: 1 },
    ]),
    entityType,
    entityId: recordId(ENTITY_PREFIXES[entityType], random.integer(1, 9999), 5),
    result: random.weighted<AuditEvent["result"]>([
      { value: "success", weight: 18 },
      { value: "failure", weight: 1 },
      { value: "denied", weight: 1 },
    ]),
    ipAddress: `${random.pick(DOCUMENTATION_RANGES)}.${String(random.integer(1, 254))}`,
  };
}

/** The KPI strip over the rows a page holds: events, and those that failed or were denied. */
function kpis(rows: readonly AuditEvent[]): SampleKpiInput[] {
  return [
    {
      id: "events",
      label: "Events",
      format: { type: "number" },
      value: { current: rows.length },
      source: { columnId: "at", aggregation: "count" },
    },
    {
      id: "refused",
      label: "Failed or denied",
      format: { type: "number" },
      value: { current: rows.filter((row): boolean => row.result !== "success").length, polarity: "lower" },
    },
  ];
}

/** Extra scenario E7's dataset. */
export const auditLogDataset = defineSampleDataset<AuditEvent>({
  scenario: { id: "audit-log", number: "E7", title: "Audit log", catalogue: "extra", entry: "DataTable", preset: "records" },
  mode: "lazy",
  rowSchema: AuditEventSchema,
  rowId: (row): string => row.id,
  defaultSize: AUDIT_LOG_SIZE,
  maxSize: AUDIT_LOG_SIZE,
  columns: [
    { id: "at", header: "When", renderer: "date", format: { type: "dateTime" }, pin: "left" },
    { id: "actor", header: "Actor", renderer: "avatar" },
    { id: "actorKind", header: "Kind", renderer: "badge" },
    { id: "action", header: "Action", renderer: "badge" },
    { id: "entityType", header: "Entity", renderer: "text" },
    { id: "entityId", header: "Record", renderer: "text" },
    { id: "result", header: "Result", renderer: "status" },
    { id: "ipAddress", header: "IP address", renderer: "text" },
  ],
  rowAt: eventAt,
  kpis,
});
