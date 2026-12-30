import { Inject, Injectable } from "@nestjs/common";
import type { Page, PageQuery, Todo } from "@repo/contracts";
import { type Activity, type ActivityAction, ActivitySchema } from "@repo/contracts/admin";

import { Clock } from "../../platform/clock.js";
import { decodeCursor, pageOf } from "../../platform/pagination/cursor.js";

/** How many entries are kept. After that each new one takes the place of the oldest. */
export const MAX_ACTIVITIES = 1000;

const ActivityPositionSchema = ActivitySchema.pick({ id: true });

/** Remembers what happened to the todos. Kept in memory, so it starts empty when the API restarts. */
@Injectable()
export class ActivityLog {
  /** The oldest first. */
  private readonly entries: Activity[] = [];
  private lastId = 0;

  public constructor(@Inject(Clock) private readonly clock: Clock) {}

  /** Adds an entry. `todo` is how the todo is now, and `previous` how it was before a change. */
  public record(action: ActivityAction, todo: Todo | null, previous: Todo | null = null): void {
    this.lastId += 1;
    this.entries.push({ id: this.lastId, action, at: this.clock.now(), todo, previous });
    if (this.entries.length > MAX_ACTIVITIES) this.entries.shift();
  }

  /** One page of the entries, the newest first. */
  public findPage({ cursor, limit }: PageQuery): Page<Activity> {
    const start = cursor === undefined ? Infinity : decodeCursor(ActivityPositionSchema, cursor).id;
    const found = this.entries.filter(({ id }): boolean => id < start).toReversed();

    return pageOf(found, limit, ({ id }): Pick<Activity, "id"> => ({ id }));
  }
}
