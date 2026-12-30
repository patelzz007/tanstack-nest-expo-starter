import { Inject } from "@nestjs/common";
import { Command, CommandHandler, EventBus, type ICommandHandler } from "@nestjs/cqrs";
import type { CreateTodo, Todo as TodoView } from "@repo/contracts";

import { TodoTitle } from "../../domain/todo-title.js";
import { Todo } from "../../domain/todo.js";
import { Clock } from "../ports/clock.js";
import { IdGenerator } from "../ports/id-generator.js";
import { TodoRepository } from "../ports/todo-repository.js";
import { TodoIdTakenError, TodoListFullError } from "../todo-errors.js";
import { toTodoView } from "../todo-view.js";

/** Adds a todo to the list, under the caller's ID if it chose one. */
export class CreateTodoCommand extends Command<TodoView> {
  public constructor(public readonly input: CreateTodo) {
    super();
  }
}

/** Refuses an ID that is taken and a list that is full, in that order, before anything changes. */
@CommandHandler(CreateTodoCommand)
export class CreateTodoHandler implements ICommandHandler<CreateTodoCommand> {
  public constructor(
    @Inject(TodoRepository) private readonly todos: TodoRepository,
    @Inject(IdGenerator) private readonly ids: IdGenerator,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(EventBus) private readonly events: EventBus,
  ) {}

  /** Makes the todo, stores it and announces it. */
  public async execute({ input: { id = this.ids.next(), title, done } }: CreateTodoCommand): Promise<TodoView> {
    if (this.todos.find(id) !== undefined) throw new TodoIdTakenError();
    if (!this.todos.hasRoom()) throw new TodoListFullError();

    const todo = Todo.create(id, { title: TodoTitle.of(title), done }, this.clock.now());
    this.todos.save(todo);
    this.events.publishAll(todo.pullEvents());

    return toTodoView(todo.state);
  }
}
