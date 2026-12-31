import type { OnModuleDestroy } from "@nestjs/common";
import type { TodoChange } from "@repo/contracts";
import { type Observable, Subject } from "rxjs";

import type { TodoChangeFeed, TodoChangePublisher } from "../application/ports/todo-changes.js";

/**
 * Tells every open stream about changes to the todos. It reaches the clients of this process only; several instances
 * would need a broker such as Redis between them.
 */
export class TodoChangeStream implements TodoChangePublisher, TodoChangeFeed, OnModuleDestroy {
  private readonly subject = new Subject<TodoChange>();

  /** Changes from the moment of subscribing. Earlier ones are not repeated: a client reads the list after connecting. */
  public readonly changes: Observable<TodoChange> = this.subject.asObservable();

  /** Reports a change that has been made. */
  public publish(change: TodoChange): void {
    this.subject.next(change);
  }

  /** Ends the open streams, because the server would otherwise wait for them before it stops. */
  public onModuleDestroy(): void {
    this.subject.complete();
  }
}
