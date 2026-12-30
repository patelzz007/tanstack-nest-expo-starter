import { Inject } from "@nestjs/common";
import { Command, CommandHandler, EventBus, type ICommandHandler } from "@nestjs/cqrs";
import type { RemovedTodo } from "@repo/contracts";

import { Clock } from "../ports/clock.js";
import { TodoRepository } from "../ports/todo-repository.js";
import { TrashRepository } from "../ports/trash-repository.js";
import { findOnList } from "../todo-lookup.js";

/** Moves a todo to the trash. Removing it again fails, because to everyone but an administrator it no longer exists. */
export class RemoveTodoCommand extends Command<RemovedTodo> {
  public constructor(public readonly id: string) {
    super();
  }
}

/** Fails for a todo that is not on the list, or that is locked. */
@CommandHandler(RemoveTodoCommand)
export class RemoveTodoHandler implements ICommandHandler<RemoveTodoCommand> {
  public constructor(
    @Inject(TodoRepository) private readonly todos: TodoRepository,
    @Inject(TrashRepository) private readonly trash: TrashRepository,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(EventBus) private readonly events: EventBus,
  ) {}

  /** Takes the todo off the list, keeps it in the trash and announces it. */
  public async execute({ id }: RemoveTodoCommand): Promise<RemovedTodo> {
    const todo = findOnList(this.todos, id);
    todo.moveToTrash(this.clock.now());
    this.todos.delete(todo.id);
    this.trash.put(todo);
    this.events.publishAll(todo.pullEvents());

    return { id: todo.id };
  }
}
