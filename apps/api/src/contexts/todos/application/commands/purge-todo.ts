import { Inject } from "@nestjs/common";
import { Command, CommandHandler, EventBus, type ICommandHandler } from "@nestjs/cqrs";
import type { RemovedTodo } from "@repo/contracts";

import { Clock } from "../ports/clock.js";
import { TrashRepository } from "../ports/trash-repository.js";
import { findInTrash } from "../todo-lookup.js";

/** Deletes a todo in the trash for good. The activity log keeps its title. */
export class PurgeTodoCommand extends Command<RemovedTodo> {
  public constructor(public readonly id: string) {
    super();
  }
}

/** Fails for a todo that is not in the trash. */
@CommandHandler(PurgeTodoCommand)
export class PurgeTodoHandler implements ICommandHandler<PurgeTodoCommand> {
  public constructor(
    @Inject(TrashRepository) private readonly trash: TrashRepository,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(EventBus) private readonly events: EventBus,
  ) {}

  /** Forgets the todo and announces it. */
  public async execute({ id }: PurgeTodoCommand): Promise<RemovedTodo> {
    const todo = findInTrash(this.trash, id);
    todo.purge(this.clock.now());
    this.trash.delete(id);
    this.events.publishAll(todo.pullEvents());

    return { id: todo.id };
  }
}
