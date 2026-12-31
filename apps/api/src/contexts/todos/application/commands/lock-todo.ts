import { Inject } from "@nestjs/common";
import { Command, CommandHandler, EventBus, type ICommandHandler } from "@nestjs/cqrs";
import type { Todo as TodoView } from "@repo/contracts";

import { Clock } from "../ports/clock.js";
import { TodoRepository } from "../ports/todo-repository.js";
import { findOnList } from "../todo-lookup.js";
import { toTodoView } from "../todo-view.js";

/** Keeps everyone but an administrator from changing or deleting a todo. Locking it twice changes nothing. */
export class LockTodoCommand extends Command<TodoView> {
  public constructor(public readonly id: string) {
    super();
  }
}

/** Fails for a todo that is not on the list. */
@CommandHandler(LockTodoCommand)
export class LockTodoHandler implements ICommandHandler<LockTodoCommand> {
  public constructor(
    @Inject(TodoRepository) private readonly todos: TodoRepository,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(EventBus) private readonly events: EventBus,
  ) {}

  /** Locks the todo, and stores and announces it only when that changed it: the answer is the same either way. */
  public async execute({ id }: LockTodoCommand): Promise<TodoView> {
    const todo = findOnList(this.todos, id);
    todo.lock(this.clock.now());
    const events = todo.pullEvents();
    if (events.length > 0) {
      this.todos.save(todo);
      this.events.publishAll(events);
    }

    return toTodoView(todo.state);
  }
}
