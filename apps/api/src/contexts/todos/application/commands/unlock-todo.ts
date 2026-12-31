import { Inject } from "@nestjs/common";
import { Command, CommandHandler, EventBus, type ICommandHandler } from "@nestjs/cqrs";
import type { Todo as TodoView } from "@repo/contracts";

import { Clock } from "../ports/clock.js";
import { TodoRepository } from "../ports/todo-repository.js";
import { findOnList } from "../todo-lookup.js";
import { toTodoView } from "../todo-view.js";

/** Lets everyone change a todo again. Unlocking a todo that is not locked changes nothing. */
export class UnlockTodoCommand extends Command<TodoView> {
  public constructor(public readonly id: string) {
    super();
  }
}

/** Fails for a todo that is not on the list. */
@CommandHandler(UnlockTodoCommand)
export class UnlockTodoHandler implements ICommandHandler<UnlockTodoCommand> {
  public constructor(
    @Inject(TodoRepository) private readonly todos: TodoRepository,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(EventBus) private readonly events: EventBus,
  ) {}

  /** Unlocks the todo, and stores and announces it only when that changed it: the answer is the same either way. */
  public async execute({ id }: UnlockTodoCommand): Promise<TodoView> {
    const todo = findOnList(this.todos, id);
    todo.unlock(this.clock.now());
    const events = todo.pullEvents();
    if (events.length > 0) {
      this.todos.save(todo);
      this.events.publishAll(events);
    }

    return toTodoView(todo.state);
  }
}
