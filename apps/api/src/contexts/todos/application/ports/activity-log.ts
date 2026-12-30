import type { Page, PageQuery } from "@repo/contracts";
import type { Activity } from "@repo/contracts/admin";

/** An entry of the log before the log has numbered it. */
export type NewActivity = Omit<Activity, "id">;

/** Where the event handlers write down what happened to the todos. */
export const ActivityLog = Symbol("ActivityLog");
export interface ActivityLog {
  /** Adds an entry, with the next number. */
  record(entry: NewActivity): void;
}

/** The log, for the queries. */
export const ActivityReader = Symbol("ActivityReader");
export interface ActivityReader {
  /** One page of the entries, the newest first. */
  page(query: PageQuery): Page<Activity>;
}
