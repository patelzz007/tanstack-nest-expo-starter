// What only the admin app may do. It has an entry of its own, so that the bundles of web and mobile do not contain it.
import { z } from "zod";

import { type ContractTree, defineHttp } from "./endpoint.js";
import { item, page } from "./envelope.js";
import { PageQuerySchema } from "./pagination.js";
import { EpochMsSchema, RemovedTodoSchema, TodoParamsSchema, TodoSchema } from "./todos.js";

/** The header that carries the key of the admin endpoints. Only a server may send it: a browser must never have the key. */
export const ADMIN_KEY_HEADER = "x-admin-api-key";

/** Long enough that nobody guesses the key. */
export const MIN_ADMIN_KEY_LENGTH = 32;
/** Says what is wrong with a key without quoting it, because this ends up in logs. */
export const MALFORMED_ADMIN_KEY = `ADMIN_API_KEY must be at least ${MIN_ADMIN_KEY_LENGTH} characters without spaces. Make one with: openssl rand -hex 32`;

/** The key of the admin endpoints, or an empty text when there is none. Visible ASCII, because it travels in a header. */
export const AdminKeySchema = z
  .string()
  .regex(new RegExp(`^(?:[\\x21-\\x7e]{${MIN_ADMIN_KEY_LENGTH},})?$`), { error: MALFORMED_ADMIN_KEY });

/**
 * The headers that open the admin endpoints. Without a key there are none, as in development. A malformed key throws
 * here, because `fetch` would refuse it with an error that quotes it.
 */
export function adminHeaders(key = ""): Record<string, string> {
  if (!AdminKeySchema.safeParse(key).success) throw new Error(MALFORMED_ADMIN_KEY);

  return key === "" ? {} : { [ADMIN_KEY_HEADER]: key };
}

/** The most days `addedPerDay` holds. */
export const MAX_OVERVIEW_DAYS = 30;

const CountSchema = z.number().int().nonnegative();

export const TodoOverviewSchema = z.object({
  /** All todos, without those in the trash. */
  total: CountSchema,
  open: CountSchema,
  done: CountSchema,
  locked: CountSchema,
  trashed: CountSchema,
  /** The part of all todos that is done, from 0 to 1. It is 0 when there are no todos. */
  completionRate: z.number().min(0).max(1),
  /**
   * How many of the todos were added on each day, the earliest day first. Only the latest days on which any were added:
   * a day without is left out. `day` is when the day began in UTC, in epoch milliseconds.
   */
  addedPerDay: z.array(z.object({ day: EpochMsSchema, count: CountSchema.min(1) })).max(MAX_OVERVIEW_DAYS),
});
export type TodoOverview = z.infer<typeof TodoOverviewSchema>;

export const ActivityActionSchema = z.enum([
  "created",
  "updated",
  "deleted",
  "restored",
  "purged",
  "locked",
  "unlocked",
  "reset",
]);
export type ActivityAction = z.infer<typeof ActivityActionSchema>;

/** One thing that happened to the todos, from whichever app. */
export const ActivitySchema = z.object({
  /** Counts up, so a later entry has a higher number. It starts at 1 again when the API restarts. */
  id: z.number().int().positive(),
  action: ActivityActionSchema,
  /** When it happened, in epoch milliseconds. */
  at: EpochMsSchema,
  /** The todo as it was afterwards, or as it was last. Null for `reset`, which is about all of them. */
  todo: TodoSchema.pick({ id: true, title: true, done: true }).nullable(),
  /** What the todo said before. Only for `updated`. */
  previous: TodoSchema.pick({ title: true, done: true }).nullable(),
});
export type Activity = z.infer<typeof ActivitySchema>;

/** A deleted todo that can still be restored. */
export const TrashedTodoSchema = TodoSchema.extend({ deletedAt: EpochMsSchema });
export type TrashedTodo = z.infer<typeof TrashedTodoSchema>;

/** What there is after a reset. */
export const TodosResetSchema = TodoOverviewSchema.pick({ total: true });
export type TodosReset = z.infer<typeof TodosResetSchema>;

/** The query string of the admin lists, which a caller may leave out. */
const PageInputSchema = PageQuerySchema.prefault({});

/**
 * The admin endpoints. They are not part of `contract`, so whatever serves or forwards only that, such as a batch or the
 * proxy of the web app, does not know them.
 *
 * Every change is a PUT or a DELETE. A browser asks for permission before it sends either to another site, which it does
 * not do for a POST without a body: any page could then reset the todos of an API that runs on the visitor's machine.
 */
export const adminContract = {
  admin: {
    overview: defineHttp({
      method: "GET",
      path: "/admin/overview",
      input: {},
      output: item(TodoOverviewSchema),
      queueable: false,
    }),
    /** Newest first. */
    activity: defineHttp({
      method: "GET",
      path: "/admin/activity",
      input: { query: PageInputSchema },
      output: page(ActivitySchema),
      queueable: false,
    }),
    /** The latest deleted first. */
    trash: defineHttp({
      method: "GET",
      path: "/admin/trash",
      input: { query: PageInputSchema },
      output: page(TrashedTodoSchema),
      queueable: false,
    }),
    restore: defineHttp({
      method: "PUT",
      path: "/admin/trash/:id/restore",
      input: { params: TodoParamsSchema },
      output: item(TodoSchema),
      queueable: false,
    }),
    /** Deletes a todo in the trash for good. */
    purge: defineHttp({
      method: "DELETE",
      path: "/admin/trash/:id",
      input: { params: TodoParamsSchema },
      output: item(RemovedTodoSchema),
      queueable: false,
    }),
    lock: defineHttp({
      method: "PUT",
      path: "/admin/todos/:id/lock",
      input: { params: TodoParamsSchema },
      output: item(TodoSchema),
      queueable: false,
    }),
    unlock: defineHttp({
      method: "DELETE",
      path: "/admin/todos/:id/lock",
      input: { params: TodoParamsSchema },
      output: item(TodoSchema),
      queueable: false,
    }),
    /** Puts the starting data back, without locks, and empties the trash. */
    reset: defineHttp({ method: "PUT", path: "/admin/reset", input: {}, output: item(TodosResetSchema), queueable: false }),
  },
} satisfies ContractTree;
