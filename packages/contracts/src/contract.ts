import { type ContractTree, defineHttp, defineStream } from "./endpoint.js";
import { item, page } from "./envelope.js";
import { HealthSchema } from "./health.js";
import {
  CreateTodoSchema,
  RemovedTodoSchema,
  ReplaceTodoSchema,
  TodoChangeSchema,
  TodoFiltersSchema,
  TodoPageQuerySchema,
  TodoParamsSchema,
  TodoSchema,
  UpdateTodoSchema,
} from "./todos.js";

/** The query string of the lists of todos, which a caller may leave out. */
const PageInputSchema = TodoPageQuerySchema.prefault({});

/** Every endpoint of the API, by resource and action. The clients and the NestJS handlers take their types from it. */
export const contract = {
  health: {
    check: defineHttp({ method: "GET", path: "/health", input: {}, output: item(HealthSchema), queueable: false }),
  },
  todos: {
    list: defineHttp({
      method: "GET",
      path: "/todos",
      input: { query: PageInputSchema },
      output: page(TodoSchema),
      queueable: false,
    }),
    byId: defineHttp({
      method: "GET",
      path: "/todos/:id",
      input: { params: TodoParamsSchema },
      output: item(TodoSchema),
      queueable: false,
    }),
    search: defineHttp({
      method: "QUERY",
      path: "/todos/search",
      input: { query: PageInputSchema, body: TodoFiltersSchema },
      output: page(TodoSchema),
      queueable: false,
    }),
    create: defineHttp({
      method: "POST",
      path: "/todos",
      input: { body: CreateTodoSchema },
      output: item(TodoSchema),
      queueable: true,
    }),
    replace: defineHttp({
      method: "PUT",
      path: "/todos/:id",
      input: { params: TodoParamsSchema, body: ReplaceTodoSchema },
      output: item(TodoSchema),
      queueable: true,
    }),
    update: defineHttp({
      method: "PATCH",
      path: "/todos/:id",
      input: { params: TodoParamsSchema, body: UpdateTodoSchema },
      output: item(TodoSchema),
      queueable: true,
    }),
    remove: defineHttp({
      method: "DELETE",
      path: "/todos/:id",
      input: { params: TodoParamsSchema },
      output: item(RemovedTodoSchema),
      queueable: true,
    }),
    changes: defineStream({ path: "/todos/changes", input: {}, event: TodoChangeSchema }),
  },
} satisfies ContractTree;
