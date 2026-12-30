import type { TodoTitle } from "./todo-title.js";

/**
 * Whether only an administrator may change a todo. A todo that was never locked is told apart from one that was
 * unlocked again, because the published todo leaves `locked` out for the first.
 */
export type TodoLock = "never-locked" | "locked" | "unlocked";

/** What a person decides about a todo: what it says and whether it is done. */
export interface TodoContent {
  readonly title: TodoTitle;
  readonly done: boolean;
}

/** Everything a todo is at one moment. It never changes: every change of the todo makes a new state. */
export interface TodoState extends TodoContent {
  /** Chosen outside the domain, and never changed. */
  readonly id: string;
  /** In epoch milliseconds, as are the other moments. */
  readonly createdAt: number;
  /** When its content last changed. Locking and the trash leave it as it is. */
  readonly updatedAt: number;
  readonly lock: TodoLock;
  /** When it was moved to the trash, or null while it is on the list. */
  readonly trashedAt: number | null;
}

/** Whether two states are the same in every respect. */
export function isSameState(left: TodoState, right: TodoState): boolean {
  return (
    left.id === right.id &&
    left.title.equals(right.title) &&
    left.done === right.done &&
    left.createdAt === right.createdAt &&
    left.updatedAt === right.updatedAt &&
    left.lock === right.lock &&
    left.trashedAt === right.trashedAt
  );
}
