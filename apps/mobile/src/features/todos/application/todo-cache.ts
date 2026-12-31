// What the todos' commands and the live stream do to the cached reads before the API has answered. It is a guess, which
// the API's next answer replaces. Registered once, where the client is made.
import {
  compareTodosBy,
  DEFAULT_TODO_ORDER,
  DEFAULT_TODO_SORT,
  type Page,
  type Todo,
  type TodoChange,
  type TodoFilters,
} from "@repo/contracts";
import type { Api, ApiClient, CacheEditor } from "@repo/query";

/** Whether a todo belongs in the results of a search. The API decides; this is for the time before it has answered. */
function matches(todo: Todo, { text, done }: TodoFilters): boolean {
  const hasText = text === undefined || todo.title.toLowerCase().includes(text.toLowerCase());
  return hasText && (done === undefined || todo.done === done);
}

/** One page of a list, and where it is among the pages that are loaded. */
interface PlacedPage {
  readonly output: Page<Todo>;
  readonly page: number;
  readonly pages: readonly Page<Todo>[];
}

/** Puts a todo on the page it belongs on, if that is this one. */
type Placement = (place: PlacedPage, todo: Todo) => Page<Todo>;

/** Puts the person's own new todo at the top. Not by its time, because the phone's clock may be wrong. */
function atTop({ output, page }: PlacedPage, todo: Todo): Page<Todo> {
  return page === 0 ? { ...output, data: [todo, ...output.data] } : output;
}

/**
 * Puts a todo where the server lists it. It need not be new: an administrator can bring an old one back. One that comes
 * after the pages that are loaded is left out, because it will be on a later page.
 */
function inOrder({ output, page, pages }: PlacedPage, todo: Todo): Page<Todo> {
  const compare = compareTodosBy(DEFAULT_TODO_SORT, DEFAULT_TODO_ORDER);
  const isAfter = (other: Todo): boolean => compare(todo, other) < 0;
  const target = pages.findIndex(({ data, meta }): boolean => meta.nextCursor === null || data.some(isAfter));
  if (target !== page) return output;

  const later = output.data.filter(isAfter);
  return { ...output, data: [...output.data.filter((other): boolean => !isAfter(other)), todo, ...later] };
}

/** Takes one todo off a page. */
function without(page: Page<Todo>, id: string): Page<Todo> {
  return { ...page, data: page.data.filter((todo): boolean => todo.id !== id) };
}

/** Changes one todo on a page. */
function withChanged(page: Page<Todo>, id: string, change: (todo: Todo) => Todo): Page<Todo> {
  return { ...page, data: page.data.map((todo): Todo => (todo.id === id ? change(todo) : todo)) };
}

/** Adds a todo to every cached list and search that it belongs in and is not in yet, and makes its detail available. */
function addTodo(cache: CacheEditor, api: Api, todo: Todo, placement: Placement): void {
  const add = (place: PlacedPage): Page<Todo> => {
    const isListed = place.pages.some(({ data }): boolean => data.some(({ id }): boolean => id === todo.id));
    return isListed ? place.output : placement(place, todo);
  };

  cache.edit(api.todos.list, (output, { page, pages }): Page<Todo> => add({ output, page, pages }));
  cache.edit(api.todos.search, (output, { page, pages, input }): Page<Todo> =>
    matches(todo, input.body) ? add({ output, page, pages }) : output,
  );
  cache.seed(api.todos.byId.queryKey({ params: { id: todo.id } }), todo);
}

/** Changes a todo wherever it is cached. A search it no longer matches loses it. */
function changeTodo(cache: CacheEditor, api: Api, id: string, change: (todo: Todo) => Todo): void {
  cache.edit(api.todos.list, (output): Page<Todo> => withChanged(output, id, change));
  cache.edit(api.todos.search, (output, { input }): Page<Todo> => {
    const { data, ...rest } = withChanged(output, id, change);
    return { ...rest, data: data.filter((todo): boolean => todo.id !== id || matches(todo, input.body)) };
  });
  cache.edit(api.todos.byId, (todo): Todo => (todo.id === id ? change(todo) : todo));
}

/** Takes a todo out of every cached list. Its detail stays, so that a screen that shows it does not go blank. */
function removeTodo(cache: CacheEditor, api: Api, id: string): void {
  cache.edit(api.todos.list, (output): Page<Todo> => without(output, id));
  cache.edit(api.todos.search, (output): Page<Todo> => without(output, id));
}

/** Writes one event of the live stream into the cache. */
export function applyTodoChange(cache: CacheEditor, api: Api, change: TodoChange): void {
  switch (change.type) {
    case "todo.created.v1":
      return addTodo(cache, api, change.todo, inOrder);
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
 * right after making it, so that changes restored from a phone's storage are shown as well.
 */
export function registerTodoUpdates({ api, registerOptimisticUpdate }: ApiClient): void {
  registerOptimisticUpdate(api.todos.create, (cache, { input: { body }, madeAt }): void => {
    const { id, title, done } = body;
    // Without an ID of its own, the todo could not be recognised when the server returns it.
    if (id !== undefined) addTodo(cache, api, { id, title, done, createdAt: madeAt, updatedAt: madeAt }, atTop);
  });
  registerOptimisticUpdate(api.todos.replace, (cache, { input: { params, body }, madeAt }): void =>
    changeTodo(cache, api, params.id, (todo): Todo => ({ ...todo, ...body, updatedAt: madeAt })),
  );
  registerOptimisticUpdate(api.todos.update, (cache, { input: { params, body }, madeAt }): void =>
    changeTodo(cache, api, params.id, (todo): Todo => ({ ...todo, ...body, updatedAt: madeAt })),
  );
  registerOptimisticUpdate(api.todos.remove, (cache, { input: { params } }): void => removeTodo(cache, api, params.id));
}
