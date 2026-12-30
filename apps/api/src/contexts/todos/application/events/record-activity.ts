import { Inject } from "@nestjs/common";
import { EventsHandler, type IEventHandler } from "@nestjs/cqrs";
import type { ActivityAction } from "@repo/contracts/admin";

import {
  TodoCreated,
  TodoEdited,
  type TodoEvent,
  type TodoListEvent,
  TodoListReset,
  TodoLocked,
  TodoMovedToTrash,
  TodoPurged,
  TodoRestored,
  TodoUnlocked,
} from "../../domain/todo-events.js";
import { ActivityLog, type NewActivity } from "../ports/activity-log.js";

/** The entry of the log for each event that is about one todo, apart from an edit, which also says what changed. */
const ACTIONS: Readonly<Record<Exclude<TodoEvent["type"], "edited">, ActivityAction>> = {
  created: "created",
  locked: "locked",
  unlocked: "unlocked",
  "moved-to-trash": "deleted",
  restored: "restored",
  purged: "purged",
};

/** The entry that says what happened. A todo is named as it was afterwards, or as it was last. */
export function activityOf(event: TodoListEvent): NewActivity {
  switch (event.type) {
    case "list-reset":
      return { action: "reset", at: event.at, todo: null, previous: null };
    case "edited": {
      const { todo, previous, at } = event;
      return {
        action: "updated",
        at,
        todo: { id: todo.id, title: todo.title.text, done: todo.done },
        previous: { title: previous.title.text, done: previous.done },
      };
    }
    default: {
      const { todo, at, type } = event;
      return { action: ACTIONS[type], at, todo: { id: todo.id, title: todo.title.text, done: todo.done }, previous: null };
    }
  }
}

/** Keeps the activity log: every change of the todos, from whichever app, is written down as it happens. */
@EventsHandler(TodoCreated, TodoEdited, TodoLocked, TodoUnlocked, TodoMovedToTrash, TodoRestored, TodoPurged, TodoListReset)
export class RecordTodoActivity implements IEventHandler<TodoListEvent> {
  public constructor(@Inject(ActivityLog) private readonly log: ActivityLog) {}

  /** Writes the entry for the event. */
  public handle(event: TodoListEvent): void {
    this.log.record(activityOf(event));
  }
}
