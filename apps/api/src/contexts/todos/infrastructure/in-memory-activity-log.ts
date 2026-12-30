import type { Page, PageQuery } from "@repo/contracts";
import { type Activity, ActivitySchema } from "@repo/contracts/admin";

import { decodeCursor, pageOf } from "../../../platform/pagination/cursor.js";
import type { ActivityLog, ActivityReader, NewActivity } from "../application/ports/activity-log.js";

/** How many entries are kept. After that each new one takes the place of the oldest. */
export const MAX_ACTIVITIES = 1000;

const ActivityPositionSchema = ActivitySchema.pick({ id: true });

/** Remembers what happened to the todos. Kept in memory, so it starts empty when the API restarts. */
export class InMemoryActivityLog implements ActivityLog, ActivityReader {
  /** The oldest first. */
  private readonly entries: Activity[] = [];
  private lastId = 0;

  /** Adds an entry with the next number. */
  public record(entry: NewActivity): void {
    this.lastId += 1;
    this.entries.push({ id: this.lastId, ...entry });
    if (this.entries.length > MAX_ACTIVITIES) this.entries.shift();
  }

  /** One page of the entries, the newest first. */
  public page({ cursor, limit }: PageQuery): Page<Activity> {
    const start = cursor === undefined ? Infinity : decodeCursor(ActivityPositionSchema, cursor).id;
    const found = this.entries.filter(({ id }): boolean => id < start).toReversed();

    return pageOf(found, limit, ({ id }): Pick<Activity, "id"> => ({ id }));
  }
}
