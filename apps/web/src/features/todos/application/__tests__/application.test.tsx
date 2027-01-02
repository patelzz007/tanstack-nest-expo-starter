import type { GridPage, GridQuery, Todo, UpdateTodo } from "@repo/contracts";
import { type ApiClient, type ReadResult, type SubscriptionState, useApiQuery } from "@repo/query";
import { act, cleanup, renderHook, type RenderHookResult, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { failure, hold } from "../../../../../../../packages/query/test/fake-api";
import { todo } from "../../../../../../../packages/query/test/fixtures";
import { DemoApi } from "../../../../../../../packages/query/test/stub-api";
import { createTodoClient } from "../../../../../test/todos/client";
import { providersOf } from "../../../../../test/todos/providers";
import {
  type CreateTodoHandle,
  type ReplaceTodoHandle,
  type TodoChangeHandle,
  useCreateTodo,
  useRemoveTodo,
  useReplaceTodo,
  useUpdateTodo,
  type WithId,
} from "../todo-commands";
import { FIRST_TODO_GRID_QUERY } from "../todo-grid-query";
import { useIsLocked, useLiveTodos, useTodo } from "../todo-queries";

const milk = todo(1, { title: "Buy milk" });
const oats = todo(2, { title: "Buy oats", done: true });
const call = todo(3, { title: "Call Ann" });
const dog = todo(4, { title: "Walk the dog" });
const ALL = [milk, oats, call, dog];

/** The grid's query of a page of `pageSize` todos, the `pageIndex`th, in the API's order or by `sorting`. */
function gridQuery(pageSize: number, sorting: GridQuery["sorting"] = [], pageIndex = 0): GridQuery {
  return { ...FIRST_TODO_GRID_QUERY, sorting, pagination: { kind: "offset", pageIndex, pageSize } };
}

/** The first page of two, by title, unless a test asks for something else. */
const BY_TITLE = gridQuery(2, [{ field: "title", direction: "asc", nulls: "last" }]);
/** The first page of two, in the API's own order: the newest first. */
const NEWEST = gridQuery(2);

/** What the hooks return to a screen that uses all of them, with the grid's page. */
interface ScreenState {
  readonly live: SubscriptionState;
  readonly page: ReadResult<GridPage<Todo>>;
  readonly detail: ReadResult<Todo>;
  readonly milkLocked: boolean;
  readonly create: CreateTodoHandle;
  readonly replace: ReplaceTodoHandle;
  readonly update: TodoChangeHandle<WithId<UpdateTodo>>;
  readonly remove: TodoChangeHandle<{ readonly id: string }>;
}

/** The titles on the page, and how many todos there are on all pages. */
interface Shown {
  readonly titles: string[];
  readonly total: number | null | undefined;
}

/** An open screen, with what the tests look at. */
interface OpenScreen extends RenderHookResult<ScreenState, GridQuery> {
  readonly server: DemoApi;
  readonly client: ApiClient;
  readonly messages: string[];
  readonly shown: () => Shown;
  /** Holds every request back until the test lets go, so that only the optimistic update can be seen. */
  readonly holdServer: () => () => void;
}

/** Opens a screen that uses every hook, on a server with four todos. */
async function openScreen(query: GridQuery = BY_TITLE): Promise<OpenScreen> {
  const server = new DemoApi(ALL);
  const { client, messages } = createTodoClient(server);
  const hook = renderHook(
    (asked: GridQuery): ScreenState => ({
      live: useLiveTodos(),
      // The page before stays on screen while the next one loads, as the grid keeps it.
      page: useApiQuery((calls) => calls.todoGrid.page.queryOptions({ body: asked }, { keepPrevious: true })),
      detail: useTodo(milk.id),
      milkLocked: useIsLocked(milk),
      create: useCreateTodo(),
      replace: useReplaceTodo(),
      update: useUpdateTodo(),
      remove: useRemoveTodo(),
    }),
    { wrapper: providersOf(client), initialProps: query },
  );
  const { result } = hook;
  const isReady = { page: { isSuccess: true }, detail: { isFetching: false }, live: { status: "open" } };
  await waitFor(() => expect(result.current).toMatchObject(isReady));

  const shown = (): Shown => ({
    titles: result.current.page.data?.rows.map(({ title }) => title) ?? [],
    total: result.current.page.data?.total,
  });
  const holdServer = (): (() => void) => {
    const { handler } = server;
    const gate = hold<undefined>();
    server.handler = async (received) => {
      await gate.promise;
      return handler(received);
    };
    return () => gate.resolve(undefined);
  };

  return { ...hook, server, client, messages, shown, holdServer };
}

/** Lets React and the client catch up. It is shorter than the pause before the pages are fetched again. */
async function settle(delayMs = 30): Promise<void> {
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, delayMs)));
}

/** For a callback that the test does not look at. */
function ignore(): void {}

/** How often the grid's page was asked for. */
function countReads({ gridQueries }: DemoApi): number {
  return gridQueries.length;
}

afterEach(cleanup);

describe("reading", () => {
  it("shows a todo from the grid until its own request has answered", async () => {
    const { client } = createTodoClient(new DemoApi(ALL));
    await client.queryClient.fetchQuery(client.api.todoGrid.page.queryOptions({ body: BY_TITLE }));
    // A page that is still loading has nothing to show, and must not get in the way.
    void client.queryClient.prefetchQuery(client.api.todoGrid.page.queryOptions({ body: gridQuery(2, [], 1) }));

    const { result } = renderHook(() => useTodo(oats.id), { wrapper: providersOf(client) });

    expect(result.current).toMatchObject({ data: oats, isPlaceholderData: true });
    await waitFor(() => expect(result.current.isPlaceholderData).toBe(false));
  });

  it("says whether a todo is locked as the grid's pages have it, and as it was opened when they do not", async () => {
    const { server, result } = await openScreen();
    expect(result.current.milkLocked).toBe(false);

    act(() => server.announce({ type: "todo.updated.v1", todo: { ...milk, locked: true } }));
    await waitFor(() => expect(result.current.milkLocked).toBe(true));

    const { client } = createTodoClient(new DemoApi([]));
    const opened = renderHook(() => useIsLocked({ ...dog, locked: true }), { wrapper: providersOf(client) });
    expect(opened.result.current).toBe(true);
    expect(renderHook(() => useIsLocked(dog), { wrapper: providersOf(client) }).result.current).toBe(false);
  });
});

describe("changing", () => {
  it("shows a new todo at the top of the first page in the API's order, as the server then does", async () => {
    const { server, result, shown, holdServer } = await openScreen(NEWEST);
    const release = holdServer();

    act(() => result.current.create.run({ title: "New" }, ignore));
    await settle();
    expect(shown()).toEqual({ titles: ["New", "Walk the dog"], total: 5 });

    release();
    await waitFor(() => expect(server.stored.map((stored) => stored.title)).toContain("New"));
    await settle();
    expect(shown()).toEqual({ titles: ["New", "Walk the dog"], total: 5 });
  });

  it("leaves a new todo to the server on a page in another order", async () => {
    const { result, shown, holdServer } = await openScreen();
    const release = holdServer();

    act(() => result.current.create.run({ title: "Add" }, ignore));
    await settle();
    expect(shown()).toEqual({ titles: ["Buy milk", "Buy oats"], total: 4 });

    release();
    await waitFor(() => expect(shown()).toEqual({ titles: ["Add", "Buy milk"], total: 5 }));
  });

  it("shows a new todo once, although the live stream reports it as well", async () => {
    const { server, client, result, shown, holdServer } = await openScreen(NEWEST);
    const release = holdServer();
    act(() => result.current.create.run({ title: "New" }, ignore));
    await settle();
    const created = result.current.page.data?.rows.at(0) ?? dog;

    act(() => server.announce({ type: "todo.created.v1", todo: created }));
    await settle();

    expect(shown()).toEqual({ titles: ["New", "Walk the dog"], total: 5 });
    const detailKey = client.api.todos.byId.queryKey({ params: { id: created.id } });
    expect(client.queryClient.getQueryData(detailKey)).toMatchObject({ title: "New" });
    release();
    await settle();
  });

  it("changes and replaces a todo on the page, in its place, and in the detail", async () => {
    const { server, result, shown, holdServer } = await openScreen(gridQuery(10, BY_TITLE.sorting));
    const release = holdServer();

    act(() => result.current.replace.run({ id: milk.id, title: "Zip it", done: false }, ignore));
    await settle();
    // It keeps its place until the server has sorted it.
    expect(shown()).toEqual({ titles: ["Zip it", "Buy oats", "Call Ann", "Walk the dog"], total: 4 });
    expect(result.current.detail.data).toMatchObject({ title: "Zip it" });

    act(() => result.current.update.run({ id: call.id, done: true }));
    await settle();
    expect(result.current.page.data?.rows.find(({ id }) => id === call.id)).toMatchObject({ done: true });

    release();
    await waitFor(() => expect(shown()).toEqual({ titles: ["Buy oats", "Call Ann", "Walk the dog", "Zip it"], total: 4 }));
    expect(server.log).toEqual(expect.arrayContaining([`PUT /todos/${milk.id}`, `PATCH /todos/${call.id}`]));
  });

  it("removes a todo, keeps its detail, and fills the page up from the next one", async () => {
    const { server, result, shown, holdServer } = await openScreen();
    const release = holdServer();

    act(() => result.current.remove.run({ id: milk.id }));
    await settle();
    expect(shown()).toEqual({ titles: ["Buy oats"], total: 3 });
    expect(result.current.detail.data).toEqual(milk);

    release();
    await waitFor(() => expect(shown()).toEqual({ titles: ["Buy oats", "Call Ann"], total: 3 }));
    expect(server.stored).toEqual([dog, call, oats]);
  });

  it("takes a refused change back, reports it, and says that a todo was not added", async () => {
    const { server, messages, result, shown } = await openScreen(NEWEST);
    server.refusesChanges = true;

    const refused: string[] = [];
    act(() => result.current.create.run({ title: "Add" }, () => refused.push("Add")));
    act(() => result.current.create.run({ title: "Add more" }, () => refused.push("Add more")));
    await waitFor(() => expect(refused).toEqual(["Add", "Add more"]));

    expect(messages).toEqual(["The list is locked", "The list is locked"]);
    await waitFor(() => expect(shown()).toEqual({ titles: ["Walk the dog", "Call Ann"], total: 4 }));
  });

  it("cannot show a todo in advance that the server will name", async () => {
    const { server, client, shown } = await openScreen(NEWEST);
    const before = shown();
    server.handler = (): Response => failure("CONFLICT");
    const creation = client.queryClient.getMutationCache().build(client.queryClient, client.api.todos.create.mutationOptions());

    await expect(creation.execute({ body: { title: "Add" } })).rejects.toThrow("Refused");

    expect(shown()).toEqual(before);
  });
});

describe("live changes", () => {
  it("appear at once, and the page is fetched again once for all of them", async () => {
    const { server, shown } = await openScreen();
    const before = countReads(server);

    act(() => server.announce({ type: "todo.updated.v1", todo: { ...milk, title: "Get milk" } }));
    await settle();
    expect(shown().titles).toEqual(["Get milk", "Buy oats"]);
    act(() => server.announce({ type: "todo.removed.v1", id: call.id }));
    act(() => server.announce({ type: "todo.created.v1", todo: todo(9, { title: "Zip it" }) }));
    await settle();
    expect(countReads(server)).toBe(before);

    await waitFor(() => expect(shown()).toEqual({ titles: ["Buy oats", "Get milk"], total: 4 }));
    expect(countReads(server)).toBe(before + 1);
  });

  it("leave the fetching to a change of our own that is still under way", async () => {
    const { server, result, holdServer } = await openScreen();
    const before = countReads(server);
    const release = holdServer();
    act(() => result.current.update.run({ id: oats.id, done: false }));
    act(() => server.announce({ type: "todo.updated.v1", todo: { ...milk, title: "Get milk" } }));

    await settle(400);
    expect(countReads(server)).toBe(before);

    release();
    await waitFor(() => expect(countReads(server)).toBe(before + 1));
  });

  it("fetch nothing more when a change of our own, which they report, was saved in the meantime", async () => {
    const { server, result, holdServer } = await openScreen();
    const before = countReads(server);
    const release = holdServer();
    act(() => result.current.update.run({ id: oats.id, done: false }));
    act(() => server.announce({ type: "todo.updated.v1", todo: { ...oats, done: false } }));
    release();

    await waitFor(() => expect(countReads(server)).toBe(before + 1));
    await settle(400);
    expect(countReads(server)).toBe(before + 1);
  });

  it("fetch nothing more when a change of our own was made and saved after them", async () => {
    const { server, result } = await openScreen();
    const before = countReads(server);
    act(() => server.announce({ type: "todo.updated.v1", todo: { ...milk, title: "Get milk" } }));
    await settle();
    act(() => result.current.update.run({ id: oats.id, done: false }));

    await waitFor(() => expect(countReads(server)).toBe(before + 1));
    await settle(400);
    expect(countReads(server)).toBe(before + 1);
  });

  it("fetch nothing when only something changed that the page does not show", async () => {
    const { server, shown } = await openScreen();
    const before = countReads(server);
    act(() => server.announce({ type: "todos.changed.v1" }));

    await settle(400);
    expect(countReads(server)).toBe(before);
    expect(shown()).toEqual({ titles: ["Buy milk", "Buy oats"], total: 4 });
  });

  it("fetch the page for a change that came after our own was saved, although one before it had started the pause", async () => {
    const { server, result, shown } = await openScreen();
    const before = countReads(server);
    act(() => server.announce({ type: "todo.updated.v1", todo: { ...milk, title: "Get milk" } }));
    await settle();
    act(() => result.current.update.run({ id: oats.id, done: false }));
    await waitFor(() => expect(countReads(server)).toBe(before + 1));

    act(() => server.announce({ type: "todo.removed.v1", id: call.id }));

    await waitFor(() => expect(countReads(server)).toBe(before + 2));
    await waitFor(() => expect(shown()).toEqual({ titles: ["Buy oats", "Get milk"], total: 3 }));
  });

  it("fetch nothing once the screen is closed", async () => {
    const { server, unmount } = await openScreen();
    const before = countReads(server);
    act(() => server.announce({ type: "todo.removed.v1", id: call.id }));

    unmount();
    await settle(400);

    expect(countReads(server)).toBe(before);
  });
});
