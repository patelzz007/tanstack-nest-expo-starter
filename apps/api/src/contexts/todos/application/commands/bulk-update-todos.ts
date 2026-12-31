import { Inject } from "@nestjs/common";
import { Command, CommandHandler, EventBus, type ICommandHandler } from "@nestjs/cqrs";
import type { GridBulkOutcome, GridSelectionScope, TodoBulkChanges } from "@repo/contracts";

import type { Todo } from "../../domain/todo.js";
import { Clock } from "../ports/clock.js";
import { TodoSelector } from "../ports/todo-grid.js";
import { TodoRepository } from "../ports/todo-repository.js";
import { changeAll, selectTodos } from "../todo-selection.js";

/** Changes the todos of a selection, such as completing many at once. The last write wins (ADR-0011). */
export class BulkUpdateTodosCommand extends Command<GridBulkOutcome> {
  public constructor(
    public readonly selection: GridSelectionScope,
    public readonly changes: TodoBulkChanges,
  ) {
    super();
  }
}

/** Changes all of them or none: a locked todo rejects the whole command, and a changed selection is a conflict. */
@CommandHandler(BulkUpdateTodosCommand)
export class BulkUpdateTodosHandler implements ICommandHandler<BulkUpdateTodosCommand> {
  public constructor(
    @Inject(TodoRepository) private readonly todos: TodoRepository,
    @Inject(TodoSelector) private readonly selector: TodoSelector,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(EventBus) private readonly events: EventBus,
  ) {}

  /** Changes the todos, stores them and announces each change. */
  public async execute({ selection, changes }: BulkUpdateTodosCommand): Promise<GridBulkOutcome> {
    const selected = selectTodos(this.todos, this.selector, selection);
    if (selected.kind === "conflict") return selected.outcome;

    const at = this.clock.now();
    const refused = changeAll(selected.todos, (todo: Todo): void => todo.amend({ done: changes.done }, at));
    if (refused !== null) return refused;

    for (const todo of selected.todos) {
      this.todos.save(todo);
      this.events.publishAll(todo.pullEvents());
    }
    return { kind: "applied", affected: selected.todos.length };
  }
}
