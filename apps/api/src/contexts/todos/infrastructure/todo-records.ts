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

/** The lock of a stored todo, which has no `locked` until it is first locked. */
function lockOf(locked: boolean | undefined): TodoLock {
  if (locked === undefined) return "never-locked";
  return locked ? "locked" : "unlocked";
}

/**
 * The aggregate of a stored todo. A todo is stored as the API publishes it, so the record is the contract's todo, and
 * one in the trash also has the moment it was deleted.
 */
export function toTodo({ id, title, done, createdAt, updatedAt, locked }: TodoRecord, trashedAt: number | null = null): Todo {
  return Todo.rehydrate({ id, title: TodoTitle.of(title), done, createdAt, updatedAt, lock: lockOf(locked), trashedAt });
}

/** How a todo is stored. */
export function toRecord(todo: Todo): TodoRecord {
  return toTodoView(todo.state);
}
