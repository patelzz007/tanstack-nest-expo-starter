import type { Todo as TodoView } from "@repo/contracts";

import type { TodoState } from "../domain/todo-state.js";

/** A todo as the API publishes it. `locked` is left out until the todo is first locked. */
export function toTodoView({ id, title, done, createdAt, updatedAt, lock }: TodoState): TodoView {
  const view: TodoView = { id, title: title.text, done, createdAt, updatedAt };

  return lock === "never-locked" ? view : { ...view, locked: lock === "locked" };
}
