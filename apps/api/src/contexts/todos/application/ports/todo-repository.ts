import type { Todo } from "../../domain/todo.js";

/**
 * The todos on the list, as aggregates, for the commands. Its methods do their work before they return, so a use case
 * that reads and then writes is not interleaved with another one.
 */
export const TodoRepository = Symbol("TodoRepository");
export interface TodoRepository {
  /** The todo on the list with this ID, if there is one. */
  find(id: string): Todo | undefined;
  /** Whether the list has room for another todo. */
  hasRoom(): boolean;
  /** Stores a todo on the list, in the place of one with the same ID. */
  save(todo: Todo): void;
  /** Takes a todo off the list. */
  delete(id: string): void;
  /** Every todo on the list, in the order in which they were first stored. */
  all(): Todo[];
  /** Makes these the only todos on the list, in this order. */
  replaceAll(todos: readonly Todo[]): void;
}

/** The todos that the list starts with, which a reset puts back. */
export const StartingTodos = Symbol("StartingTodos");
export interface StartingTodos {
  /** New aggregates of the starting todos, in their order. */
  load(): Todo[];
}
