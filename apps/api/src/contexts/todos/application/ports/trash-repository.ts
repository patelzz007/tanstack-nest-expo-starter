import type { Todo } from "../../domain/todo.js";

/**
 * The todos in the trash, as aggregates, for the commands. It may forget the earliest deleted when it is full, because
 * deleting must always work.
 */
export const TrashRepository = Symbol("TrashRepository");
export interface TrashRepository {
  /** The todo in the trash with this ID, if there is one. */
  find(id: string): Todo | undefined;
  /** Keeps a todo that was moved to the trash, in the place of an earlier one with the same ID. */
  put(todo: Todo): void;
  /** Forgets a todo in the trash. */
  delete(id: string): void;
  /** Forgets all of them. */
  clear(): void;
}
