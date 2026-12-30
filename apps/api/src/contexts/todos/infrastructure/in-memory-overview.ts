import { MAX_OVERVIEW_DAYS, type TodoOverview } from "@repo/contracts/admin";

import type { OverviewReader } from "../application/ports/todo-readers.js";
import type { InMemoryTodos } from "./in-memory-todos.js";
import type { InMemoryTrash } from "./in-memory-trash.js";
import type { TodoRecord } from "./todo-records.js";

const DAY_MS = 24 * 60 * 60 * 1000;

/** How many of the todos were added on each day, for the latest days on which any were. */
function countByDay(todos: readonly TodoRecord[]): TodoOverview["addedPerDay"] {
  const counts = new Map<number, number>();
  for (const { createdAt } of todos) {
    const day = createdAt - (createdAt % DAY_MS);
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }

  return [...counts]
    .map(([day, count]): { day: number; count: number } => ({ day, count }))
    .toSorted((left, right): number => left.day - right.day)
    .slice(-MAX_OVERVIEW_DAYS);
}

/** Sums up the todos. */
export function summarise(todos: readonly TodoRecord[], trashed: number): TodoOverview {
  const total = todos.length;
  const done = todos.filter((todo): boolean => todo.done).length;

  return {
    total,
    open: total - done,
    done,
    locked: todos.filter(({ locked }): boolean => locked === true).length,
    trashed,
    completionRate: total === 0 ? 0 : done / total,
    addedPerDay: countByDay(todos),
  };
}

/** Works the numbers out from the list and the trash in memory each time it is asked: a projection, not a copy. */
export class InMemoryOverview implements OverviewReader {
  public constructor(
    private readonly todos: InMemoryTodos,
    private readonly trash: InMemoryTrash,
  ) {}

  /** The numbers at this moment. */
  public overview(): TodoOverview {
    return summarise(this.todos.snapshot(), this.trash.size);
  }
}
