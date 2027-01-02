import { Inject } from "@nestjs/common";
import { Command, CommandHandler, EventBus, type ICommandHandler } from "@nestjs/cqrs";
import type { GridBulkOutcome, GridSelectionScope } from "@repo/contracts";

import type { Todo } from "../../domain/todo.js";
import { Clock } from "../ports/clock.js";
import { TodoSelector } from "../ports/todo-grid.js";
import { TodoRepository } from "../ports/todo-repository.js";
import { TrashRepository } from "../ports/trash-repository.js";
import { changeAll, selectTodos } from "../todo-selection.js";

/** Moves the todos of a selection to the trash, from where an administrator can restore them. */
export class BulkRemoveTodosCommand extends Command<GridBulkOutcome> {
  public constructor(public readonly selection: GridSelectionScope) {
    super();
  }
}

/** Removes all of them or none: a locked todo rejects the whole command, and a changed selection is a conflict. */
@CommandHandler(BulkRemoveTodosCommand)
export class BulkRemoveTodosHandler implements ICommandHandler<BulkRemoveTodosCommand> {
  public constructor(
    @Inject(TodoRepository) private readonly todos: TodoRepository,
    @Inject(TodoSelector) private readonly selector: TodoSelector,
    @Inject(TrashRepository) private readonly trash: TrashRepository,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(EventBus) private readonly events: EventBus,
  ) {}

  /** Takes the todos off the list, keeps them in the trash and announces each. */
  public async execute({ selection }: BulkRemoveTodosCommand): Promise<GridBulkOutcome> {
    const selected = selectTodos(this.todos, this.selector, selection);
    if (selected.kind === "conflict") return selected.outcome;

    const at = this.clock.now();
    const refused = changeAll(selected.todos, (todo: Todo): void => todo.moveToTrash(at));
    if (refused !== null) return refused;

    for (const todo of selected.todos) {
      this.todos.delete(todo.id);
      this.trash.put(todo);
      this.events.publishAll(todo.pullEvents());
    }
    return { kind: "applied", affected: selected.todos.length };
  }
}
