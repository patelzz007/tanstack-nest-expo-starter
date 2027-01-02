// Extra scenario E7, Audit log: 100,000 events, newest first. Row `i` falls in its own slot of the sample year,
// `AUDIT_LOG_SLOT_MS` wide, counted back from the as-of moment, so the log is in strict chronological order (to the
// millisecond) and any row can be made alone. The actors are a fixed team, made from their own seed; addresses come
// only from the documentation ranges of RFC 5737. Every draw is in the admin showcase's order.

import { sampleEmail, sampleTeam, type SamplePerson } from "./sample-names.js";
import { createSampleRandom, seedOf, type NonEmptyList, type SampleRandom } from "./sample-random.js";
import { SAMPLE_AS_OF_MS, SAMPLE_WINDOW_END_MS, SAMPLE_WINDOW_START_MS } from "./sample-time.js";
import { recordId } from "./sample-values.js";

/** The dataset's id, also its seed text. */
export const AUDIT_LOG_ID = "audit-log";
/** The most events the log holds, which is also what a page gets when it asks for no size. */
export const AUDIT_LOG_SIZE = 100_000;
/** The width of each event's slot: the sample year split into `AUDIT_LOG_SIZE` slots. */
export const AUDIT_LOG_SLOT_MS = Math.floor((SAMPLE_WINDOW_END_MS - SAMPLE_WINDOW_START_MS) / AUDIT_LOG_SIZE);

/** Who acts: a person of the team, or a service. */
export type AuditActorKind = "user" | "service";
/** What was done. */
export type AuditAction = "create" | "update" | "delete" | "sign-in" | "sign-out" | "export" | "permission-change";
/** What it was done to. */
export type AuditEntityType = "invoice" | "customer" | "order" | "user" | "role" | "report";
/** How it went. */
export type AuditResult = "success" | "failure" | "denied";

/** One event. `at` is epoch ms, to the millisecond. The keys are in the admin's order. */
export type AuditEvent = {
  readonly id: string;
  readonly at: number;
  readonly actorKind: AuditActorKind;
  readonly actor: string;
  readonly actorEmail: string | null;
  readonly action: AuditAction;
  readonly entityType: AuditEntityType;
  readonly entityId: string;
  readonly result: AuditResult;
  readonly ipAddress: string;
};

/** The actor's part of an event. */
type AuditActor = Pick<AuditEvent, "actorKind" | "actor" | "actorEmail">;

/** The people who act, the same for every row. */
export const AUDIT_LOG_TEAM: readonly SamplePerson[] = sampleTeam(createSampleRandom(seedOf("audit-log:team")), 24);
/** A team member with their place in the team (from 1), which their e-mail address carries. */
interface TeamMember {
  readonly person: SamplePerson;
  readonly serial: number;
}

/** The team, each with their place. */
const TEAM_MEMBERS: readonly TeamMember[] = AUDIT_LOG_TEAM.map((person, index): TeamMember => ({ person, serial: index + 1 }));
/** Services that act on their own. */
const SERVICES: NonEmptyList<string> = ["billing-worker", "nightly-sync", "report-scheduler", "import-runner"];
/** RFC 5737's documentation ranges: addresses that never belong to anyone. */
const DOCUMENTATION_RANGES: NonEmptyList<string> = ["192.0.2", "198.51.100", "203.0.113"];
/** The entity types with the prefix of their record ids, in the order a draw picks from. */
const ENTITIES: NonEmptyList<{ readonly type: AuditEntityType; readonly prefix: string }> = [
  { type: "invoice", prefix: "INV" },
  { type: "customer", prefix: "CUS" },
  { type: "order", prefix: "SO" },
  { type: "user", prefix: "USR" },
  { type: "role", prefix: "ROL" },
  { type: "report", prefix: "RPT" },
];

/** Who acted: one of the team (with an address) or a service (without). */
function actorOf(random: SampleRandom): AuditActor {
  if (random.chance(0.15)) {
    return { actorKind: "service", actor: random.pick(SERVICES), actorEmail: null };
  }
  const { person, serial } = random.pick(TEAM_MEMBERS);
  return { actorKind: "user", actor: person.fullName, actorEmail: sampleEmail(person, serial) };
}

/** Event `index`: inside its own slot, so a later index is always an earlier instant. */
export function auditEventAt(random: SampleRandom, index: number): AuditEvent {
  const entity = random.pick(ENTITIES);
  return {
    id: recordId("EVT", index + 1, 7),
    at: SAMPLE_AS_OF_MS - index * AUDIT_LOG_SLOT_MS - random.integer(1, AUDIT_LOG_SLOT_MS - 1),
    ...actorOf(random),
    action: random.weighted<AuditAction>([
      { value: "create", weight: 3 },
      { value: "update", weight: 6 },
      { value: "delete", weight: 1 },
      { value: "sign-in", weight: 4 },
      { value: "sign-out", weight: 2 },
      { value: "export", weight: 1 },
      { value: "permission-change", weight: 1 },
    ]),
    entityType: entity.type,
    entityId: recordId(entity.prefix, random.integer(1, 9999), 5),
    result: random.weighted<AuditResult>([
      { value: "success", weight: 18 },
      { value: "failure", weight: 1 },
      { value: "denied", weight: 1 },
    ]),
    ipAddress: `${random.pick(DOCUMENTATION_RANGES)}.${String(random.integer(1, 254))}`,
  };
}
