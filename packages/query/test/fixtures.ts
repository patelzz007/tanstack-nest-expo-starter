import type { Page, Todo } from "@repo/contracts";

/** A UUID that ends in a number, so that tests can tell IDs apart. */
export function uuid(index: number): string {
  return `0b0f3f4e-6c1d-4d3a-9a53-${String(index).padStart(12, "0")}`;
}

/** A todo with a number in its ID and title. */
export function todo(index: number, changes: Partial<Todo> = {}): Todo {
  return { id: uuid(index), title: `Todo ${index}`, done: false, createdAt: index, updatedAt: index, ...changes };
}

/** One page of todos. */
export function page(data: Todo[], nextCursor: string | null = null): Page<Todo> {
  return { data, meta: { nextCursor, limit: 20 } };
}

/** Makes IDs that count up, so that a test can say which one was used. */
export function countingIds(start = 100): () => string {
  let next = start;
  return (): string => uuid(next++);
}
