import type { Page, PageQuery } from "@repo/contracts";
import type { Activity } from "@repo/contracts/admin";

/** An entry of the log before the log has numbered it. */
export type NewActivity = Omit<Activity, "id">;

/**
 * Where the event handlers write down what happened to the todos. The event bus of `@nestjs/cqrs` neither awaits an
 * event handler nor passes on what it throws, so an implementation must be synchronous and in-process, and must not
 * fail: then the entry is written before the command answers and before the change is announced. What it throws is only
 * logged, and the change stands. A durable log, in a database or another process, needs an outbox written in the same
 * transaction as the change (rule 56), not the event bus.
 */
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
