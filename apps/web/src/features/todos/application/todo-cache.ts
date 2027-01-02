// What the todos' commands and the live stream do to the cached reads before the API has answered. It is a guess, which
// the API's next answer replaces. Registered once for each client, where the client is made. The page reads the todos
// through the grid only, so its cached pages and each todo's detail are what is edited.
import {
  compareTodosBy,
  DEFAULT_TODO_ORDER,
  DEFAULT_TODO_SORT,
  type GridPage,
  type GridQuery,
  type Todo,
  type TodoChange,
} from "@repo/contracts";
import type { Api, ApiClient, CacheEditor } from "@repo/query";

/**
 * Puts a new todo on the grid's first page when the grid shows every todo in the API's own order (and the search, if
 * any, finds it); any other page, order or filter is left to the next fetch, which follows the change.
 */
function withNewOnGrid(output: GridPage<Todo>, todo: Todo, query: GridQuery): GridPage<Todo> {
  const { pagination, sorting, filter, search } = query;
  const first = pagination.kind === "offset" ? pagination.pageIndex === 0 : pagination.cursor === null;
  const found = todo.title.toLowerCase().includes(search.trim().toLowerCase());
  if (!first || sorting.length > 0 || filter !== null || !found) return output;
  if (output.rows.some(({ id }): boolean => id === todo.id)) return output;
  const rows = [...output.rows, todo].toSorted(compareTodosBy(DEFAULT_TODO_SORT, DEFAULT_TODO_ORDER));
  return { ...output, rows: rows.slice(0, pagination.pageSize), total: output.total === null ? null : output.total + 1 };
}

/** Takes one todo off a page of the grid. */
function withoutOnGrid(output: GridPage<Todo>, id: string): GridPage<Todo> {
  const rows = output.rows.filter((todo): boolean => todo.id !== id);
  const total = output.total === null ? null : output.total + rows.length - output.rows.length;
  return { ...output, rows, total };
}

/** Adds a todo to every cached page it belongs on, and makes its detail available. */
function addTodo(cache: CacheEditor, api: Api, todo: Todo): void {
  cache.edit(api.todoGrid.page, (output, { input }): GridPage<Todo> => withNewOnGrid(output, todo, input.body));
  cache.seed(api.todos.byId.queryKey({ params: { id: todo.id } }), todo);
}

/** Changes a todo wherever it is cached. */
function changeTodo(cache: CacheEditor, api: Api, id: string, change: (todo: Todo) => Todo): void {
  // On the grid it keeps its place, also when it no longer matches: the next fetch, which follows the change, moves it.
  cache.edit(api.todoGrid.page, (output): GridPage<Todo> => ({
    ...output,
    rows: output.rows.map((todo): Todo => (todo.id === id ? change(todo) : todo)),
  }));
  cache.edit(api.todos.byId, (todo): Todo => (todo.id === id ? change(todo) : todo));
}

/** Takes a todo off every cached page. Its detail stays, so that a dialog that shows it does not go blank. */
function removeTodo(cache: CacheEditor, api: Api, id: string): void {
  cache.edit(api.todoGrid.page, (output): GridPage<Todo> => withoutOnGrid(output, id));
}

/** Writes one event of the live stream into the cache. */
export function applyTodoChange(cache: CacheEditor, api: Api, change: TodoChange): void {
  switch (change.type) {
    case "todo.created.v1":
      return addTodo(cache, api, change.todo);
    case "todo.updated.v1":
      return changeTodo(cache, api, change.todo.id, (): Todo => change.todo);
    case "todo.removed.v1":
      return removeTodo(cache, api, change.id);
    case "todos.changed.v1":
      // Something that only the admin app shows, such as the trash.
      return;
  }
}

/**
 * Tells a client how each change to a todo looks before the server has confirmed it. Call it once for every client,
 * right after making it.
 */
export function registerTodoUpdates({ api, registerOptimisticUpdate }: ApiClient): void {
  registerOptimisticUpdate(api.todos.create, (cache, { input: { body }, madeAt }): void => {
    const { id, title, done } = body;
    // Without an ID of its own, the todo could not be recognised when the server returns it.
    if (id !== undefined) addTodo(cache, api, { id, title, done, createdAt: madeAt, updatedAt: madeAt });
  });
  registerOptimisticUpdate(api.todos.replace, (cache, { input: { params, body }, madeAt }): void =>
    changeTodo(cache, api, params.id, (todo): Todo => ({ ...todo, ...body, updatedAt: madeAt })),
  );
  registerOptimisticUpdate(api.todos.update, (cache, { input: { params, body }, madeAt }): void =>
    changeTodo(cache, api, params.id, (todo): Todo => ({ ...todo, ...body, updatedAt: madeAt })),
  );
  registerOptimisticUpdate(api.todos.remove, (cache, { input: { params } }): void => removeTodo(cache, api, params.id));
}
