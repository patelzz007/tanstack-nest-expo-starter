import { Inject } from "@nestjs/common";
import { Command, CommandHandler, EventBus, type ICommandHandler } from "@nestjs/cqrs";
import type { ReplaceTodo, Todo as TodoView } from "@repo/contracts";

import { TodoTitle } from "../../domain/todo-title.js";
import { Clock } from "../ports/clock.js";
import { TodoRepository } from "../ports/todo-repository.js";
import { findOnList } from "../todo-lookup.js";
import { toTodoView } from "../todo-view.js";

/** Replaces everything about a todo that a person can change. It does not create a todo that is missing. */
export class ReplaceTodoCommand extends Command<TodoView> {
  public constructor(
    public readonly id: string,
    public readonly input: ReplaceTodo,
  ) {
    super();
  }
}

/** Fails for a todo that is not on the list, or that is locked. */
@CommandHandler(ReplaceTodoCommand)
export class ReplaceTodoHandler implements ICommandHandler<ReplaceTodoCommand> {
  public constructor(
    @Inject(TodoRepository) private readonly todos: TodoRepository,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(EventBus) private readonly events: EventBus,
  ) {}

  /** Changes the todo, stores it and announces it. */
  public async execute({ id, input: { title, done } }: ReplaceTodoCommand): Promise<TodoView> {
    const todo = findOnList(this.todos, id);
    todo.replace({ title: TodoTitle.of(title), done }, this.clock.now());
    this.todos.save(todo);
    this.events.publishAll(todo.pullEvents());

    return toTodoView(todo.state);
  }
}
