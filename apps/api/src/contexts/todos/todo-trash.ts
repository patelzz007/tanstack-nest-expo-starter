import { Injectable } from "@nestjs/common";
import type { Page, PageQuery, Todo } from "@repo/contracts";
import { type TrashedTodo, TrashedTodoSchema } from "@repo/contracts/admin";

import { decodeCursor, pageOf } from "../../platform/pagination/cursor.js";
import { compareTodos } from "./todo-cursor.js";

/** How many deleted todos are kept: as many as a full list holds, so that deleting all of it can be undone. */
export const MAX_TRASHED_TODOS = 1000;

const TrashPositionSchema = TrashedTodoSchema.pick({ deletedAt: true, id: true });
type TrashPosition = Pick<TrashedTodo, "deletedAt" | "id">;

/** A deleted todo as it was, and when it was deleted. */
interface Entry {
  readonly todo: Todo;
  readonly deletedAt: number;
}

/** Orders the latest deleted first, by the rule that puts the newest todo first in the list. */
function compareTrashed(left: TrashPosition, right: TrashPosition): number {
  return compareTodos({ createdAt: left.deletedAt, id: left.id }, { createdAt: right.deletedAt, id: right.id });
}

/** Holds deleted todos in memory, until they are restored, deleted for good, or pushed out by later ones. */
@Injectable()
export class TodoTrash {
  /** By the ID of the todo, the earliest deleted first. */
  private readonly entries = new Map<string, Entry>();

  /** How many todos are in the trash. */
  public get size(): number {
    return this.entries.size;
  }

  /** The deleted todo with this ID, as it was, if it is in the trash. */
  public find(id: string): Todo | undefined {
    return this.entries.get(id)?.todo;
  }

  /** One page of the trash, the latest deleted first. */
  public findPage({ cursor, limit }: PageQuery): Page<TrashedTodo> {
    const start = cursor === undefined ? undefined : decodeCursor(TrashPositionSchema, cursor);
    const found = [...this.entries.values()]
      .map(({ todo, deletedAt }): TrashedTodo => ({ ...todo, deletedAt }))
      .filter((todo): boolean => start === undefined || compareTrashed(todo, start) > 0)
      .toSorted(compareTrashed);

    return pageOf(found, limit, ({ deletedAt, id }): TrashPosition => ({ deletedAt, id }));
  }

  /**
   * Keeps a deleted todo. When the trash is full the earliest deleted goes for good, because deleting must always work.
   * So does an earlier todo with the same ID, which a client may have used again.
   */
  public add(todo: Todo, deletedAt: number): void {
    // Taken out first, because a map keeps the place of a key that it already has.
    this.entries.delete(todo.id);
    this.entries.set(todo.id, { todo, deletedAt });

    const [earliest] = this.entries.keys();
    if (this.entries.size > MAX_TRASHED_TODOS) this.entries.delete(earliest);
  }

  /** Forgets a deleted todo. */
  public delete(id: string): void {
    this.entries.delete(id);
  }

  /** Forgets all of them. */
  public clear(): void {
    this.entries.clear();
  }
}
