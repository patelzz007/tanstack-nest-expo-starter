import type { TodoChange } from "@repo/contracts";
import type { Observable } from "rxjs";

/**
 * Where the event handlers announce a change to everyone who watches the list. The event bus of `@nestjs/cqrs` neither
 * awaits an event handler nor passes on what it throws, so an implementation must be synchronous and in-process, and must
 * not fail: then the change is announced before the command answers, and after the log has it. What it throws is only
 * logged, and the change stands. A broker or another process needs an outbox written in the same transaction as the
 * change (rule 56), not the event bus.
 */
export const TodoChangePublisher = Symbol("TodoChangePublisher");
export interface TodoChangePublisher {
  /** Reports a change that has been made. */
  publish(change: TodoChange): void;
}

/** The changes, for whoever watches the list. */
export const TodoChangeFeed = Symbol("TodoChangeFeed");
export interface TodoChangeFeed {
  /** Changes from the moment of subscribing. Earlier ones are not repeated: a watcher reads the list after it starts. */
  readonly changes: Observable<TodoChange>;
}
