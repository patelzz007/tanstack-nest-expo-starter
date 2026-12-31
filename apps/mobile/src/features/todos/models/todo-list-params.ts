import { TodoFiltersSchema } from "@repo/contracts";
import { z } from "zod";

/** The search and filter in the list's address, so that a link can open a search. What it cannot read, it ignores. */
export const TodoListParamsSchema = z.object({
  text: TodoFiltersSchema.shape.text.catch(undefined),
  done: z.enum(["true", "false"]).optional().catch(undefined),
});
export type TodoListParams = z.infer<typeof TodoListParamsSchema>;
