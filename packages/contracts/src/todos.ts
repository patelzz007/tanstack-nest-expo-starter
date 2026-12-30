import { z } from "zod";

import { type SortOrder, sortablePageQuery } from "./pagination.js";

const MAX_TITLE_LENGTH = 200;

/** In small letters, so that one ID cannot name two todos. */
export const TodoIdSchema = z.uuid().toLowerCase();

/** A moment, in epoch milliseconds. */
export const EpochMsSchema = z.number().int().nonnegative();

export const TodoSchema = z.object({
  id: TodoIdSchema,
  title: z.string().min(1).max(MAX_TITLE_LENGTH),
  done: z.boolean(),
  /** In epoch milliseconds, as is `updatedAt`. */
  createdAt: EpochMsSchema,
  updatedAt: EpochMsSchema,
  /** Whether only an administrator can change or delete it. Absent on a todo that was never locked. */
  locked: z.boolean().optional(),
});
export type Todo = z.infer<typeof TodoSchema>;

/** A title as a person types it: spaces around it do not count. */
const TitleInputSchema = z
  .string()
  .trim()
  .min(1, { error: "Enter a title" })
  .max(MAX_TITLE_LENGTH, { error: `Title must be at most ${MAX_TITLE_LENGTH} characters` });

export const TodoParamsSchema = z.strictObject({ id: TodoIdSchema });

/** A new todo. The client may choose the ID, so that a todo made offline can be changed before the API has seen it. */
export const CreateTodoSchema = z.strictObject({
  id: TodoIdSchema.optional(),
  title: TitleInputSchema,
  done: z.boolean().default(false),
});
export type CreateTodo = z.infer<typeof CreateTodoSchema>;

/** Everything about a todo that can be changed, for replacing it as a whole. */
export const ReplaceTodoSchema = z.strictObject({ title: TitleInputSchema, done: z.boolean() });
export type ReplaceTodo = z.infer<typeof ReplaceTodoSchema>;

/** Only the fields to change. */
export const UpdateTodoSchema = ReplaceTodoSchema.partial().refine(
  ({ title, done }): boolean => title !== undefined || done !== undefined,
  { error: "Change at least one field" },
);
export type UpdateTodo = z.infer<typeof UpdateTodoSchema>;

/** Filters that are left out do not narrow the result. */
export const TodoFiltersSchema = z.strictObject({
  text: z.string().trim().max(MAX_TITLE_LENGTH).optional(),
  done: z.boolean().optional(),
});
export type TodoFilters = z.infer<typeof TodoFiltersSchema>;

export const RemovedTodoSchema = TodoSchema.pick({ id: true });
export type RemovedTodo = z.infer<typeof RemovedTodoSchema>;

/** One change to the list, as the live stream reports it. */
export const TodoChangeSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("todo.created.v1"), todo: TodoSchema }),
  z.object({ type: z.literal("todo.updated.v1"), todo: TodoSchema }),
  z.object({ type: z.literal("todo.removed.v1"), id: TodoIdSchema }),
  /** Something else changed, such as the trash. It does not say what, because everyone can read the stream. */
  z.object({ type: z.literal("todos.changed.v1") }),
]);
export type TodoChange = z.infer<typeof TodoChangeSchema>;

/** What a numbered page of todos can be sorted by. */
export const TodoSortSchema = z.enum(["title", "done", "createdAt", "updatedAt"]);
export type TodoSort = z.infer<typeof TodoSortSchema>;

/** The query string of the list and the search. */
export const TodoPageQuerySchema = sortablePageQuery(TodoSortSchema);
export type TodoPageQuery = z.output<typeof TodoPageQuerySchema>;

/** The order of the todos unless a caller asks for another: the newest first. */
export const DEFAULT_TODO_SORT: TodoSort = "createdAt";
export const DEFAULT_TODO_ORDER: SortOrder = "desc";

/** Orders two todos by one field, the lowest first. */
function compareField(sort: TodoSort): (left: Todo, right: Todo) => number {
  switch (sort) {
    case "title": {
      // As a person sorts: capitals make no difference, and 9 comes before 10. The language is fixed, so that the API
      // and every browser agree.
      const { compare } = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
      return (left, right): number => compare(left.title, right.title);
    }
    case "done":
      return (left, right): number => Number(left.done) - Number(right.done);
    case "createdAt":
    case "updatedAt":
      return (left, right): number => left[sort] - right[sort];
  }
}

/** Orders todos that are equal in the field they are sorted by: the newest first, and then by ID. */
function compareTie(left: Todo, right: Todo): number {
  return right.createdAt - left.createdAt || (left.id < right.id ? -1 : Number(left.id !== right.id));
}

/**
 * The order of the numbered pages. The API sorts with it, and a client uses it to guess where a new todo will be before
 * the API has answered.
 */
export function compareTodosBy(sort: TodoSort, order: SortOrder): (left: Todo, right: Todo) => number {
  const compare = compareField(sort);
  const direction = order === "asc" ? 1 : -1;

  return (left, right): number => direction * compare(left, right) || compareTie(left, right);
}
