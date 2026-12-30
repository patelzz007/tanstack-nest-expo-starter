import { TodoFiltersSchema, TodoParamsSchema } from "@repo/contracts";
import type { Href } from "expo-router";
import { z } from "zod";

/** Where the todos live in the app. */
export const TODO_ROUTES: { readonly list: Href; readonly detail: (id: string) => Href } = {
  list: "/todos",
  detail: (id: string): Href => ({ pathname: "/todos/[id]", params: { id } }),
};

/** The one todo a screen shows. */
export const TodoRouteParamsSchema = z.object(TodoParamsSchema.shape);

/** The search and filter in the list's address, so that a link can open a search. What it cannot read, it ignores. */
export const TodoListParamsSchema = z.object({
  text: TodoFiltersSchema.shape.text.catch(undefined),
  done: z.enum(["true", "false"]).optional().catch(undefined),
});
export type TodoListParams = z.infer<typeof TodoListParamsSchema>;
