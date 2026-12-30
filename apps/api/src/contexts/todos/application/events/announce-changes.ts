import { Inject } from "@nestjs/common";
import { EventsHandler, type IEventHandler } from "@nestjs/cqrs";
import type { TodoChange } from "@repo/contracts";

import {
  TodoCreated,
  TodoEdited,
  type TodoListEvent,
  TodoListReset,
  TodoLocked,
  TodoMovedToTrash,
  TodoPurged,
  TodoRestored,
  TodoUnlocked,
} from "../../domain/todo-events.js";
import { TodoChangePublisher } from "../ports/todo-changes.js";
import { toTodoView } from "../todo-view.js";

/**
 * What the live stream says about an event. Everyone can read the stream, and the trash is for administrators, so it
 * learns only that something changed when the trash does.
 */
export function changesOf(event: TodoListEvent): TodoChange[] {
  switch (event.type) {
    case "created":
    case "restored":
      return [{ type: "todo.created.v1", todo: toTodoView(event.todo) }];
    case "edited":
    case "locked":
    case "unlocked":
      return [{ type: "todo.updated.v1", todo: toTodoView(event.todo) }];
    case "moved-to-trash":
      return [{ type: "todo.removed.v1", id: event.todo.id }];
    case "purged":
      return [{ type: "todos.changed.v1" }];
    case "list-reset":
      // Removals come first, so that no list a client holds overflows. The trash and the log changed as well, also
      // when no todo did.
      return [
        ...event.removedIds.map((id): TodoChange => ({ type: "todo.removed.v1", id })),
        ...event.changes.map(({ kind, todo }): TodoChange => ({
          type: kind === "re-added" ? "todo.created.v1" : "todo.updated.v1",
          todo: toTodoView(todo),
        })),
        { type: "todos.changed.v1" },
      ];
  }
}

/** Keeps the live stream up to date: every change of the todos is announced to everyone who watches. */
@EventsHandler(TodoCreated, TodoEdited, TodoLocked, TodoUnlocked, TodoMovedToTrash, TodoRestored, TodoPurged, TodoListReset)
export class AnnounceTodoChanges implements IEventHandler<TodoListEvent> {
  public constructor(@Inject(TodoChangePublisher) private readonly publisher: TodoChangePublisher) {}

  /** Publishes what the event changed. */
  public handle(event: TodoListEvent): void {
    for (const change of changesOf(event)) this.publisher.publish(change);
  }
}
