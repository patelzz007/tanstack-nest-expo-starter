import type { Page, Todo } from "@repo/contracts";
import type { ApiClient } from "@repo/query";

/**
 * Says how a change looks before the server has confirmed it. Call it once for every client, right after making it and
 * before the first render. The wrapper takes the change back when the server refuses it.
 */
export function registerTodoUpdates({ api: { todos }, registerOptimisticUpdate }: ApiClient): void {
  registerOptimisticUpdate(todos.update, (cache, { input: { params, body }, madeAt }): void => {
    /** Changes the todo, and returns every other one as it is. */
    const change = (todo: Todo): Todo => (todo.id === params.id ? { ...todo, ...body, updatedAt: madeAt } : todo);

    // `edit` runs for every cached result of the endpoint: each page of each list, whatever was asked for.
    cache.edit(todos.list, (page): Page<Todo> => ({ ...page, data: page.data.map(change) }));
    cache.edit(todos.byId, change);
  });

  registerOptimisticUpdate(todos.remove, (cache, { input: { params } }): void =>
    cache.edit(todos.list, (page): Page<Todo> => ({ ...page, data: page.data.filter(({ id }): boolean => id !== params.id) })),
  );
}
