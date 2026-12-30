import { Inject } from "@nestjs/common";
import { Command, CommandHandler, EventBus, type ICommandHandler } from "@nestjs/cqrs";
import type { Todo as TodoView } from "@repo/contracts";

import { Clock } from "../ports/clock.js";
import { TodoRepository } from "../ports/todo-repository.js";
import { TrashRepository } from "../ports/trash-repository.js";
import { TodoIdInUseError, TodoListFullError } from "../todo-errors.js";
import { findInTrash } from "../todo-lookup.js";
import { toTodoView } from "../todo-view.js";

/** Puts a deleted todo back on the list as it was. When there is no place for it, it stays in the trash. */
export class RestoreTodoCommand extends Command<TodoView> {
  public constructor(public readonly id: string) {
    super();
  }
}

/** Fails for a todo that is not in the trash, an ID that a new todo has taken, and a full list, in that order. */
@CommandHandler(RestoreTodoCommand)
export class RestoreTodoHandler implements ICommandHandler<RestoreTodoCommand> {
  public constructor(
    @Inject(TodoRepository) private readonly todos: TodoRepository,
    @Inject(TrashRepository) private readonly trash: TrashRepository,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(EventBus) private readonly events: EventBus,
  ) {}

  /** Moves the todo from the trash to the list and announces it. */
  public async execute({ id }: RestoreTodoCommand): Promise<TodoView> {
    const todo = findInTrash(this.trash, id);
    if (this.todos.find(id) !== undefined) throw new TodoIdInUseError();
    if (!this.todos.hasRoom()) throw new TodoListFullError();

    todo.restore(this.clock.now());
    this.todos.save(todo);
    this.trash.delete(id);
    this.events.publishAll(todo.pullEvents());

    return toTodoView(todo.state);
  }
}
