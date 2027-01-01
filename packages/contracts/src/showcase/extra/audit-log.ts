// The rows of the showcase's audit-log dataset (extra scenario E7), as `/showcase-datasets/audit-log` serves them:
// 100,000 events the API makes from a seed, newest first. `at` is epoch ms, to the millisecond.

import { z } from "zod";

/** How many events the log holds. */
export const AUDIT_LOG_SIZE = 100_000;

/** The people who act in the log, as the API's seeded generator names them. */
export const AUDIT_LOG_PEOPLE: readonly string[] = [
  "Wynramon Teoqiqel",
  "Dovravel Teoqumbe",
  "Caelolix Vorqavin",
  "Lyssomon Yarruvra",
  "Kaethlix Lorvuvra",
  "Selvolix Thaliqel",
  "Fenwynor Nakhuvra",
  "Zevrawyn Yarrathi",
  "Kaethlix Ivoxosk",
  "Galdonor Yarruvra",
  "Elythwyn Halqiqel",
  "Avelzar Halqathi",
  "Jorviquen Teoqiqel",
  "Elythwyn Yarrosk",
  "Vexomon Sunvaryx",
  "Rovhavel Teoqiqel",
  "Selvorin Thalumbe",
  "Wynrazar Quelosk",
  "Caeloquen Ivoxumbe",
  "Ilothbek Pryvavin",
  "Vexolix Odavathi",
  "Elythnor Teoqaryx",
  "Yorvirin Lorvathi",
  "Ulvraquen Halqavin",
];

/** The services that act on their own. */
export const AUDIT_LOG_SERVICES: readonly string[] = ["billing-worker", "nightly-sync", "report-scheduler", "import-runner"];

/** One event. */
export const AuditEventSchema = z.object({
  id: z.string(),
  at: z.int(),
  actorKind: z.enum(["user", "service"]),
  actor: z.string(),
  actorEmail: z.email().nullable(),
  action: z.enum(["create", "update", "delete", "sign-in", "sign-out", "export", "permission-change"]),
  entityType: z.enum(["invoice", "customer", "order", "user", "role", "report"]),
  entityId: z.string(),
  result: z.enum(["success", "failure", "denied"]),
  ipAddress: z.ipv4(),
});
export type AuditEvent = z.output<typeof AuditEventSchema>;
