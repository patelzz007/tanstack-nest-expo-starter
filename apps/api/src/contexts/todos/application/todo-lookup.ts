import type { Todo } from "../domain/todo.js";
import type { TodoRepository } from "./ports/todo-repository.js";
import type { TrashRepository } from "./ports/trash-repository.js";
import { TodoNotFoundError, TodoNotTrashedError } from "./todo-errors.js";

/** The todo on the list with this ID. Fails when there is none. */
export function findOnList(todos: TodoRepository, id: string): Todo {
  const todo = todos.find(id);
  if (todo === undefined) throw new TodoNotFoundError();

  return todo;
}

/** The todo in the trash with this ID. Fails when there is none. */
export function findInTrash(trash: TrashRepository, id: string): Todo {
  const todo = trash.find(id);
  if (todo === undefined) throw new TodoNotTrashedError();

  return todo;
}
