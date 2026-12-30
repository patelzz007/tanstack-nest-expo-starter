import { Inject } from "@nestjs/common";
import { Command, CommandHandler, EventBus, type ICommandHandler } from "@nestjs/cqrs";
import type { Todo as TodoView, UpdateTodo } from "@repo/contracts";

import { TodoTitle } from "../../domain/todo-title.js";
import { Clock } from "../ports/clock.js";
import { TodoRepository } from "../ports/todo-repository.js";
import { findOnList } from "../todo-lookup.js";
import { toTodoView } from "../todo-view.js";

/** Changes only the fields of a todo that were sent. */
export class UpdateTodoCommand extends Command<TodoView> {
  public constructor(
    public readonly id: string,
    public readonly input: UpdateTodo,
  ) {
    super();
  }
}

/** Fails for a todo that is not on the list, or that is locked. */
@CommandHandler(UpdateTodoCommand)
export class UpdateTodoHandler implements ICommandHandler<UpdateTodoCommand> {
  public constructor(
    @Inject(TodoRepository) private readonly todos: TodoRepository,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(EventBus) private readonly events: EventBus,
  ) {}

  /** Changes the todo, stores it and announces it. */
  public async execute({ id, input: { title, done } }: UpdateTodoCommand): Promise<TodoView> {
    const todo = findOnList(this.todos, id);
    todo.amend({ title: title === undefined ? undefined : TodoTitle.of(title), done }, this.clock.now());
    this.todos.save(todo);
    this.events.publishAll(todo.pullEvents());

    return toTodoView(todo.state);
  }
}
