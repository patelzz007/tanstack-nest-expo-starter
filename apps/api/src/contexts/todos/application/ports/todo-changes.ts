import type { TodoChange } from "@repo/contracts";
import type { Observable } from "rxjs";

/** Where the event handlers announce a change to everyone who watches the list. */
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
