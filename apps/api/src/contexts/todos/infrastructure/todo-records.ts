import { readFile } from "node:fs/promises";

import { type Todo as TodoRecord, TodoSchema } from "@repo/contracts";
import { z } from "zod";

import { toTodoView } from "../application/todo-view.js";
import type { TodoLock } from "../domain/todo-state.js";
import { TodoTitle } from "../domain/todo-title.js";
import { Todo } from "../domain/todo.js";

export type { TodoRecord };

/** How many todos fit in memory. */
export const MAX_TODOS = 1000;

const SeedSchema = z
  .array(TodoSchema)
  .max(MAX_TODOS)
  .refine((todos): boolean => new Set(todos.map(({ id }): string => id)).size === todos.length, { error: "IDs must be unique" });

/** Reads the todos the API starts with. A file that does not match the contract stops the application from starting. */
export async function readSeed(file: URL): Promise<TodoRecord[]> {
  return SeedSchema.parse(JSON.parse(await readFile(file, "utf8")));
}

/**
 * A stored todo that is no longer a todo by the rules of the domain. The store is at fault, not the caller, so the API
 * answers it as an internal error rather than as invalid input.
 */
export class UnreadableTodoRecordError extends Error {
  public override readonly name: string = "UnreadableTodoRecordError";

  public constructor(id: string, options: ErrorOptions) {
    super(`The stored todo ${id} cannot be read back`, options);
  }
}

/** The title of a stored todo. Fails as unreadable when the domain does not take it. */
function titleOf({ id, title }: TodoRecord): TodoTitle {
  try {
    return TodoTitle.of(title);
  } catch (error) {
    throw new UnreadableTodoRecordError(id, { cause: error });
  }
}

/** The lock of a stored todo, which has no `locked` until it is first locked. */
function lockOf(locked: boolean | undefined): TodoLock {
  if (locked === undefined) return "never-locked";
  return locked ? "locked" : "unlocked";
}

/**
 * The aggregate of a stored todo. A todo is stored as the API publishes it, so the record is the contract's todo, and
 * one in the trash also has the moment it was deleted. Fails with `UnreadableTodoRecordError` for a record that breaks
 * the rules of a todo.
 */
export function toTodo(record: TodoRecord, trashedAt: number | null = null): Todo {
  const { id, done, createdAt, updatedAt, locked } = record;

  return Todo.rehydrate({ id, title: titleOf(record), done, createdAt, updatedAt, lock: lockOf(locked), trashedAt });
}

/**
 * How a todo on the list is stored. Only a todo that is not in the trash can be, because the record has no place for
 * the moment it was deleted: the trash keeps its own records.
 */
export function toRecord(todo: Todo): TodoRecord {
  if (todo.state.trashedAt !== null) throw new Error("A todo in the trash cannot be kept on the list");

  return toTodoView(todo.state);
}
