import { TodoSchema } from "@repo/contracts";
import type { z } from "zod";

export const TodoPositionSchema = TodoSchema.pick({ createdAt: true, id: true });

/**
 * Where a todo stands in the list. It consists of values that never change, so a position stays valid when todos before
 * it are added or removed, and even when the todo itself is gone. An offset would repeat or skip todos then.
 */
export type TodoPosition = z.infer<typeof TodoPositionSchema>;

/** Orders the newest todo first. The ID decides between todos of the same millisecond. */
export function compareTodos(left: TodoPosition, right: TodoPosition): number {
  if (left.createdAt !== right.createdAt) return right.createdAt - left.createdAt;
  if (left.id === right.id) return 0;
  return left.id < right.id ? -1 : 1;
}
