import { type ResetChange, TodoListReset } from "./todo-events.js";
import type { Todo } from "./todo.js";

/**
 * What putting the starting todos back changes on a list that holds `current`. A starting todo that is on the list as it
 * started is not named, so that only what differs is announced.
 */
export function resetTodoList(current: readonly Todo[], starting: readonly Todo[], at: number): TodoListReset {
  const before = new Map(current.map((todo): [string, Todo] => [todo.id, todo]));
  const startingIds = new Set(starting.map(({ id }): string => id));

  const removedIds = current.map(({ id }): string => id).filter((id): boolean => !startingIds.has(id));
  const changes = starting.flatMap((todo): ResetChange[] => {
    const previous = before.get(todo.id);
    if (previous === undefined) return [{ kind: "re-added", todo: todo.state }];

    return previous.isSameAs(todo) ? [] : [{ kind: "reverted", todo: todo.state }];
  });

  return new TodoListReset(removedIds, changes, at);
}
