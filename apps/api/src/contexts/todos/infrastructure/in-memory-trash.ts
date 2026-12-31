import type { Page, PageQuery } from "@repo/contracts";
import { type TrashedTodo, TrashedTodoSchema } from "@repo/contracts/admin";

import { decodeCursor, pageOf } from "../../../platform/pagination/cursor.js";
import type { TrashReader } from "../application/ports/todo-readers.js";
import type { TrashRepository } from "../application/ports/trash-repository.js";
import { toTodoView } from "../application/todo-view.js";
import type { Todo } from "../domain/todo.js";
import { compareTodos } from "./todo-position.js";
import { toTodo } from "./todo-records.js";

/** How many deleted todos are kept: as many as a full list holds, so that deleting all of it can be undone. */
export const MAX_TRASHED_TODOS = 1000;

const TrashPositionSchema = TrashedTodoSchema.pick({ deletedAt: true, id: true });
type TrashPosition = Pick<TrashedTodo, "deletedAt" | "id">;

/** Orders the latest deleted first, by the rule that puts the newest todo first in the list. */
function compareTrashed(left: TrashPosition, right: TrashPosition): number {
  return compareTodos({ createdAt: left.deletedAt, id: left.id }, { createdAt: right.deletedAt, id: right.id });
}

/** How a todo in the trash is stored. Only a todo that was moved to the trash can be. */
function toTrashedRecord(todo: Todo): TrashedTodo {
  const { trashedAt } = todo.state;
  if (trashedAt === null) throw new Error("Only a todo that was moved to the trash can be kept in it");

  return { ...toTodoView(todo.state), deletedAt: trashedAt };
}

/** Holds deleted todos in memory, until they are restored, deleted for good, or pushed out by later ones. */
export class InMemoryTrash implements TrashRepository, TrashReader {
  /** By the ID of the todo, the earliest deleted first. */
  private readonly records = new Map<string, TrashedTodo>();

  /** How many todos are in the trash. */
  public get size(): number {
    return this.records.size;
  }

  /** The deleted todo with this ID, as it was, if it is in the trash. */
  public find(id: string): Todo | undefined {
    const record = this.records.get(id);
    return record === undefined ? undefined : toTodo(record, record.deletedAt);
  }

  /**
   * Keeps a deleted todo. When the trash is full the earliest deleted goes for good, because deleting must always work.
   * So does an earlier todo with the same ID, which a client may have used again.
   */
  public put(todo: Todo): void {
    const record = toTrashedRecord(todo);
    // Taken out first, because a map keeps the place of a key that it already has.
    this.records.delete(record.id);
    this.records.set(record.id, record);

    const [earliest] = this.records.keys();
    if (this.records.size > MAX_TRASHED_TODOS) this.records.delete(earliest);
  }

  /** Forgets a deleted todo. */
  public delete(id: string): void {
    this.records.delete(id);
  }

  /** Forgets all of them. */
  public clear(): void {
    this.records.clear();
  }

  /** One page of the trash, the latest deleted first. */
  public page({ cursor, limit }: PageQuery): Page<TrashedTodo> {
    const start = cursor === undefined ? undefined : decodeCursor(TrashPositionSchema, cursor);
    const found = [...this.records.values()]
      .filter((todo): boolean => start === undefined || compareTrashed(todo, start) > 0)
      .toSorted(compareTrashed);

    return pageOf(found, limit, ({ deletedAt, id }): TrashPosition => ({ deletedAt, id }));
  }
}
