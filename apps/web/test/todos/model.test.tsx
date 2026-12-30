import type { Page, Todo, UpdateTodo } from "@repo/contracts";
import type { ApiClient, RequestError, SubscriptionStatus } from "@repo/query";
import type { UseQueryResult } from "@tanstack/react-query";
import { act, cleanup, renderHook, type RenderHookResult, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { failure, hold } from "../../../../packages/query/test/fake-api";
import { FakeTodoApi } from "../../../../packages/query/test/fake-todo-api";
import { todo } from "../../../../packages/query/test/fixtures";
import {
  type CreateTodoHandle,
  type ReplaceTodoHandle,
  type TodoChangeHandle,
  useCreateTodo,
  useRemoveTodo,
  useReplaceTodo,
  useUpdateTodo,
  type WithId,
} from "../../src/features/todos/model/todo-changes";
import {
  todoPageOptions,
  type TodoPageRequest,
  useLiveTodos,
  useTodo,
  useTodoPage,
} from "../../src/features/todos/model/todo-queries";
import { createTodoClient } from "./client";
import { providersOf } from "./providers";

const milk = todo(1, { title: "Buy milk" });
const oats = todo(2, { title: "Buy oats", done: true });
const call = todo(3, { title: "Call Ann" });
const dog = todo(4, { title: "Walk the dog" });
const ALL = [milk, oats, call, dog];

/** The first page of two, by title, unless a test asks for something else. */
const BY_TITLE: TodoPageRequest = { filters: {}, page: 1, limit: 2, sort: "title", order: "asc" };
const NEWEST: Partial<TodoPageRequest> = { sort: "createdAt", order: "desc" };

/** What the hooks return to a screen that uses all of them. */
interface ScreenState {
  readonly live: { readonly status: SubscriptionStatus };
  readonly page: UseQueryResult<Page<Todo>, RequestError>;
  readonly detail: UseQueryResult<Todo, RequestError>;
  readonly create: CreateTodoHandle;
  readonly replace: ReplaceTodoHandle;
  readonly update: TodoChangeHandle<WithId<UpdateTodo>>;
  readonly remove: TodoChangeHandle<{ readonly id: string }>;
}

/** The titles on the page, and how many todos there are on all pages. */
interface Shown {
  readonly titles: string[];
  readonly total: number | undefined;
}

/** An open screen, with what the tests look at. */
interface OpenScreen extends RenderHookResult<ScreenState, TodoPageRequest> {
  readonly server: FakeTodoApi;
  readonly client: ApiClient;
  readonly messages: string[];
  readonly shown: () => Shown;
  /** Holds every request back until the test lets go, so that only the optimistic update can be seen. */
  readonly holdServer: () => () => void;
}

/** Opens a screen that uses every hook, on a server with four todos. */
async function openScreen(request: Partial<TodoPageRequest> = {}): Promise<OpenScreen> {
  const server = new FakeTodoApi(ALL);
  const { client, messages } = createTodoClient(server);
  const hook = renderHook(
    (asked: TodoPageRequest): ScreenState => ({
      live: useLiveTodos(),
      page: useTodoPage(asked),
      detail: useTodo(milk.id),
      create: useCreateTodo(),
      replace: useReplaceTodo(),
      update: useUpdateTodo(),
      remove: useRemoveTodo(),
    }),
    { wrapper: providersOf(client), initialProps: { ...BY_TITLE, ...request } },
  );
  const { result } = hook;
  const isReady = { page: { isSuccess: true }, detail: { isFetching: false }, live: { status: "open" } };
  await waitFor(() => expect(result.current).toMatchObject(isReady));

  const shown = (): Shown => ({
    titles: result.current.page.data?.data.map(({ title }) => title) ?? [],
    total: result.current.page.data?.meta.total,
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

/** How often a page was asked for. */
function countReads({ log }: FakeTodoApi): number {
  return log.filter((line) => /^(?:GET|QUERY) .*page=/.test(line)).length;
}

afterEach(cleanup);

describe("reading", () => {
  it("sorts and pages all todos, and keeps the page before until the next one is there", async () => {
    const { rerender, result, shown } = await openScreen();
    expect(shown()).toEqual({ titles: ["Buy milk", "Buy oats"], total: 4 });

    rerender({ ...BY_TITLE, page: 2 });
    expect(shown().titles).toEqual(["Buy milk", "Buy oats"]);
    expect(result.current.page.isPlaceholderData).toBe(true);

    await waitFor(() => expect(shown()).toEqual({ titles: ["Call Ann", "Walk the dog"], total: 4 }));
  });

  it("searches with QUERY when a filter narrows, and reads the list when none does", async () => {
    const { server, client, shown } = await openScreen({ filters: { text: " buy ", done: false } });

    expect(shown()).toEqual({ titles: ["Buy milk"], total: 1 });
    expect(server.calls).toContainEqual({
      method: "QUERY",
      path: "/todos/search?limit=2&page=1&sort=title&order=asc",
      key: undefined,
      body: { text: "buy", done: false },
    });
    expect(todoPageOptions(client.api, { ...BY_TITLE, filters: { text: "  " } }).queryKey).toEqual(
      todoPageOptions(client.api, BY_TITLE).queryKey,
    );
  });

  it("shows a todo from the table until its own request has answered", async () => {
    const { client } = createTodoClient(new FakeTodoApi(ALL));
    await client.queryClient.fetchQuery(todoPageOptions(client.api, BY_TITLE));
    // A page that is still loading has nothing to show, and must not get in the way.
    void client.queryClient.prefetchQuery(todoPageOptions(client.api, { ...BY_TITLE, page: 2 }));

    const { result } = renderHook(() => useTodo(oats.id), { wrapper: providersOf(client) });

    expect(result.current).toMatchObject({ data: oats, isPlaceholderData: true });
    await waitFor(() => expect(result.current.isPlaceholderData).toBe(false));
  });
});

describe("changing", () => {
  const search = { filters: { text: "buy" } };

  it.each<{ where: string; request: Partial<TodoPageRequest>; title: string; shows: Shown }>([
    { where: "in its place", request: {}, title: "Buy nuts", shows: { titles: ["Buy milk", "Buy nuts"], total: 5 } },
    { where: "at the top of the newest", request: NEWEST, title: "New", shows: { titles: ["New", "Walk the dog"], total: 5 } },
    { where: "not before its page", request: {}, title: "Zip it", shows: { titles: ["Buy milk", "Buy oats"], total: 5 } },
    { where: "in a search it matches", request: search, title: "BUY tea", shows: { titles: ["Buy milk", "Buy oats"], total: 3 } },
    { where: "not in one it does not", request: search, title: "Tea", shows: { titles: ["Buy milk", "Buy oats"], total: 2 } },
  ])("shows a new todo $where, as the server then does", async ({ request, title, shows }) => {
    const { server, result, shown, holdServer } = await openScreen(request);
    const release = holdServer();

    act(() => result.current.create.run({ title }, ignore));
    await settle();
    expect(shown()).toEqual(shows);

    release();
    await waitFor(() => expect(server.stored.map((stored) => stored.title)).toContain(title));
    await settle();
    expect(shown()).toEqual(shows);
  });

  it("counts a new todo of an earlier page, and leaves it to the server what moves onto this one", async () => {
    const { result, shown, holdServer } = await openScreen({ page: 2 });
    const release = holdServer();

    act(() => result.current.create.run({ title: "Add" }, ignore));
    await settle();
    expect(shown()).toEqual({ titles: ["Call Ann", "Walk the dog"], total: 5 });

    release();
    await waitFor(() => expect(shown()).toEqual({ titles: ["Buy oats", "Call Ann"], total: 5 }));
  });

  it("shows a new todo once, although the live stream reports it as well", async () => {
    const { server, client, result, shown, holdServer } = await openScreen(NEWEST);
    const release = holdServer();
    act(() => result.current.create.run({ title: "New" }, ignore));
    await settle();
    const created = result.current.page.data?.data.at(0) ?? dog;

    act(() => server.announce({ type: "todo.created.v1", todo: created }));
    await settle();

    expect(shown()).toEqual({ titles: ["New", "Walk the dog"], total: 5 });
    const detailKey = client.api.todos.byId.queryKey({ params: { id: created.id } });
    expect(client.queryClient.getQueryData(detailKey)).toMatchObject({ title: "New" });
    release();
    await settle();
  });

  it("changes and replaces a todo on the page and in the detail", async () => {
    const { server, result, shown, holdServer } = await openScreen({ filters: { done: false }, limit: 10 });
    const release = holdServer();

    act(() => result.current.replace.run({ id: milk.id, title: "Zip it", done: false }, ignore));
    await settle();
    // It keeps its place until the server has sorted it.
    expect(shown()).toEqual({ titles: ["Zip it", "Call Ann", "Walk the dog"], total: 3 });
    expect(result.current.detail.data).toMatchObject({ title: "Zip it" });

    act(() => result.current.update.run({ id: call.id, done: true }));
    await settle();
    // It no longer matches the filter.
    expect(shown()).toEqual({ titles: ["Zip it", "Walk the dog"], total: 2 });

    release();
    await waitFor(() => expect(shown()).toEqual({ titles: ["Walk the dog", "Zip it"], total: 2 }));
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

  it("removes a todo from a search as well", async () => {
    const { result, shown, holdServer } = await openScreen({ filters: { text: "buy" } });
    const release = holdServer();

    act(() => result.current.remove.run({ id: oats.id }));
    await settle();
    expect(shown()).toEqual({ titles: ["Buy milk"], total: 1 });

    release();
    await settle();
    expect(shown()).toEqual({ titles: ["Buy milk"], total: 1 });
  });

  it("takes a refused change back, reports it, and says that a todo was not added", async () => {
    const { server, messages, result, shown } = await openScreen();
    server.refusesChanges = true;

    const refused: string[] = [];
    act(() => result.current.create.run({ title: "Add" }, () => refused.push("Add")));
    act(() => result.current.create.run({ title: "Add more" }, () => refused.push("Add more")));
    await waitFor(() => expect(refused).toEqual(["Add", "Add more"]));

    expect(messages).toEqual(["The list is locked", "The list is locked"]);
    await waitFor(() => expect(shown()).toEqual({ titles: ["Buy milk", "Buy oats"], total: 4 }));
  });

  it("keeps a list up to date that was read without a page number, and so without a total", async () => {
    const { client, result, holdServer } = await openScreen();
    const { queryKey, ...options } = client.api.todos.list.queryOptions();
    await client.queryClient.fetchQuery({ queryKey, ...options });
    const release = holdServer();

    act(() => result.current.remove.run({ id: dog.id }));
    act(() => result.current.create.run({ title: "New" }, ignore));
    await settle();

    const list = client.queryClient.getQueryData(queryKey);
    expect(list?.data.map(({ title }) => title)).toEqual(["New", "Call Ann"]);
    expect(list?.meta.total).toBeUndefined();
    release();
    await settle();
  });

  it("cannot show a todo in advance that the server will name", async () => {
    const { server, client, shown } = await openScreen();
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
