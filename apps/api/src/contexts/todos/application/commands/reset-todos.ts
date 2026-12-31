import { Inject } from "@nestjs/common";
import { Command, CommandHandler, EventBus, type ICommandHandler } from "@nestjs/cqrs";
import type { TodosReset } from "@repo/contracts/admin";

import { resetTodoList } from "../../domain/todo-list.js";
import { Clock } from "../ports/clock.js";
import { StartingTodos, TodoRepository } from "../ports/todo-repository.js";
import { TrashRepository } from "../ports/trash-repository.js";

/** Puts the starting todos back, without locks, and empties the trash. The activity log stays, and says that it happened. */
export class ResetTodosCommand extends Command<TodosReset> {}

/** Announces only the todos that differ, and then that the trash and the log changed, also when no todo did. */
@CommandHandler(ResetTodosCommand)
export class ResetTodosHandler implements ICommandHandler<ResetTodosCommand> {
  public constructor(
    @Inject(TodoRepository) private readonly todos: TodoRepository,
    @Inject(StartingTodos) private readonly starting: StartingTodos,
    @Inject(TrashRepository) private readonly trash: TrashRepository,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(EventBus) private readonly events: EventBus,
  ) {}

  /** Replaces the list, empties the trash and announces what that changed. */
  public async execute(): Promise<TodosReset> {
    const starting = this.starting.load();
    const reset = resetTodoList(this.todos.all(), starting, this.clock.now());
    this.todos.replaceAll(starting);
    this.trash.clear();
    this.events.publish(reset);

    return { total: starting.length };
  }
}
