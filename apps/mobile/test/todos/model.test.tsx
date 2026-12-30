import type { ReplaceTodo, Todo, TodoFilters, UpdateTodo } from "@repo/contracts";
import { type ApiClient, ApiProvider, createApiClient, type RequestError, type SubscriptionStatus } from "@repo/query";
import { QueryClientProvider, type UseInfiniteQueryResult, type UseQueryResult } from "@tanstack/react-query";
import { act, renderHook, type RenderHookResult, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";

import { hold } from "../../../../packages/query/test/fake-api";
import { FakeTodoApi } from "../../../../packages/query/test/fake-todo-api";
import { todo, uuid } from "../../../../packages/query/test/fixtures";
import { registerTodoUpdates } from "../../src/features/todos/model/todo-cache";
import {
  type TodoChangeHandle,
  useCreateTodo,
  useRemoveTodo,
  useReplaceTodo,
  useUpdateTodo,
  type WithId,
} from "../../src/features/todos/model/todo-changes";
import { useLiveTodos, useTodo, useTodos } from "../../src/features/todos/model/todo-queries";

const milk = todo(1, { title: "Buy milk" });
const oats = todo(2, { title: "Buy oats", done: true });
const call = todo(3, { title: "Call Ann" });
/** The ID that the client gives to a new todo. */
const NEW_ID = uuid(9);

/** What the hooks return to a screen that uses all of them. */
interface ScreenState {
  readonly live: { readonly status: SubscriptionStatus };
  readonly all: UseInfiniteQueryResult<Todo[], RequestError>;
  readonly found: UseInfiniteQueryResult<Todo[], RequestError>;
  readonly detail: UseQueryResult<Todo, RequestError>;
  readonly create: TodoChangeHandle<{ readonly title: string }>;
  readonly replace: TodoChangeHandle<WithId<ReplaceTodo>>;
  readonly update: TodoChangeHandle<WithId<UpdateTodo>>;
  readonly remove: TodoChangeHandle<{ readonly id: string }>;
}

interface ScreenProps {
  readonly filters: TodoFilters;
}

/** An open screen, with what the tests look at. */
interface OpenScreen extends RenderHookResult<ScreenState, ScreenProps> {
  readonly server: FakeTodoApi;
  readonly client: ApiClient;
  readonly messages: string[];
  /** The titles in a list. */
  readonly titles: (list: "all" | "found") => string[] | undefined;
  /** Holds every request back until the test lets go, so that only the optimistic update can be seen. */
  readonly holdServer: () => () => void;
}

/** Makes the providers that an app puts around its screens. */
function providersOf(client: ApiClient): (props: { children: ReactNode }) => ReactNode {
  return ({ children }) => (
    <ApiProvider client={client}>
      <QueryClientProvider client={client.queryClient}>{children}</QueryClientProvider>
    </ApiProvider>
  );
}

/** The clients of this test. Unused data waits for minutes to be thrown away, and Jest would wait with it. */
const clients: ApiClient[] = [];

afterEach(() => {
  for (const { queryClient } of clients.splice(0)) queryClient.clear();
});

/** A client on a fake API, prepared as the app prepares it, with the messages of failed changes. */
function createTodoClient(server: FakeTodoApi): { client: ApiClient; messages: string[] } {
  const messages: string[] = [];
  const client = createApiClient({
    baseUrl: "https://api.test",
    fetch: server.fetch,
    createId: () => NEW_ID,
    onChangeFailed: ({ error }): void => void messages.push(error.message),
  });
  registerTodoUpdates(client);
  clients.push(client);

  return { client, messages };
}

/** Opens a screen that uses every hook, on a server with three todos. */
async function openScreen(filters: TodoFilters = {}, detail = milk.id): Promise<OpenScreen> {
  const server = new FakeTodoApi([milk, oats, call]);
  const { client, messages } = createTodoClient(server);
  const hook = await renderHook(
    (props: ScreenProps): ScreenState => ({
      live: useLiveTodos(),
      all: useTodos({}),
      found: useTodos(props.filters),
      detail: useTodo(detail),
      create: useCreateTodo(),
      replace: useReplaceTodo(),
      update: useUpdateTodo(),
      remove: useRemoveTodo(),
    }),
    { wrapper: providersOf(client), initialProps: { filters } },
  );
  const { result } = hook;
  await waitFor(() => expect(result.current).toMatchObject({ all: { isSuccess: true }, live: { status: "open" } }));

  const titles: OpenScreen["titles"] = (list) => result.current[list].data?.map(({ title }) => title);
  const holdServer: OpenScreen["holdServer"] = () => {
    const { handler } = server;
    const gate = hold<undefined>();
    server.handler = async (received) => {
      await gate.promise;
      return handler(received);
    };
    return () => gate.resolve(undefined);
  };

  return { ...hook, server, client, messages, titles, holdServer };
}

/** Lets React and the timers of the client catch up. */
async function settle(): Promise<void> {
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 30)));
}

describe("reading", () => {
  it("loads the list page by page as one array", async () => {
    const { result, titles } = await openScreen();
    expect(titles("all")).toEqual(["Call Ann", "Buy oats"]);
    expect(result.current.all.hasNextPage).toBe(true);

    await act(() => result.current.all.fetchNextPage());

    await waitFor(() => expect(titles("all")).toEqual(["Call Ann", "Buy oats", "Buy milk"]));
    expect(result.current.all.hasNextPage).toBe(false);
  });

  it("searches with QUERY, and keeps the previous results until the new ones are there", async () => {
    const { server, rerender, titles } = await openScreen({ text: " buy ", done: false });
    await waitFor(() => expect(titles("found")).toEqual(["Buy milk"]));
    expect(server.calls).toContainEqual({
      method: "QUERY",
      path: "/todos/search?limit=20",
      key: undefined,
      body: { text: "buy", done: false },
    });

    await rerender({ filters: { done: true } });
    expect(titles("found")).toEqual(["Buy milk"]);
    await waitFor(() => expect(titles("found")).toEqual(["Buy oats"]));
  });

  it("reads the ordinary list when no filter narrows anything", async () => {
    const { server } = await openScreen({ text: "  " });

    expect(server.log.filter((line) => line.startsWith("QUERY"))).toEqual([]);
  });

  it("shows a todo from a list until its own request has answered", async () => {
    const { client, holdServer } = await openScreen();
    const release = holdServer();

    const { result } = await renderHook(() => useTodo(call.id), { wrapper: providersOf(client) });
    expect(result.current).toMatchObject({ data: call, isPlaceholderData: true });

    release();
    await waitFor(() => expect(result.current.isPlaceholderData).toBe(false));
  });

  it("knows nothing of a todo that no list holds", async () => {
    const server = new FakeTodoApi([call]);
    const { client } = createTodoClient(server);
    // An empty result in the cache, as a search that is still loading leaves it, must not get in the way.
    void client.queryClient.prefetchInfiniteQuery(client.api.todos.search.infiniteQueryOptions({ body: { text: "x" } }));

    const { result } = await renderHook(() => useTodo(call.id), { wrapper: providersOf(client) });

    await waitFor(() => expect(result.current).toMatchObject({ data: call, isPlaceholderData: false }));
  });
});

describe("changing", () => {
  it("adds a todo at the top, and to the searches it matches", async () => {
    const { server, result, titles, holdServer } = await openScreen({ text: "tea" });
    await waitFor(() => expect(titles("found")).toEqual([]));
    expect(titles("all")).toHaveLength(2);
    await act(() => result.current.all.fetchNextPage());
    await waitFor(() => expect(titles("all")).toHaveLength(3));
    const release = holdServer();

    await act(() => result.current.create.run({ title: "Buy TEA" }));
    await settle();
    expect(titles("all")).toEqual(["Buy TEA", "Call Ann", "Buy oats", "Buy milk"]);
    expect(titles("found")).toEqual(["Buy TEA"]);

    release();
    await settle();
    expect(server.stored.map(({ title }) => title)).toContain("Buy TEA");
    await waitFor(() => expect(titles("found")).toEqual(["Buy TEA"]));

    await act(() => server.announce({ type: "todo.created.v1", todo: todo(8, { title: "Coffee" }) }));
    await waitFor(() => expect(titles("all")).toContain("Coffee"));
    expect(titles("found")).toEqual(["Buy TEA"]);
  });

  it("adds a todo once, although the live stream reports it as well", async () => {
    const { server, client, result, titles, holdServer } = await openScreen();
    const release = holdServer();
    await act(() => result.current.create.run({ title: "New" }));
    await settle();

    await act(() => server.announce({ type: "todo.created.v1", todo: todo(9, { title: "New" }) }));
    await settle();
    expect(titles("all")).toEqual(["New", "Call Ann", "Buy oats"]);
    expect(client.queryClient.getQueryData(client.api.todos.byId.queryKey({ params: { id: NEW_ID } }))).toMatchObject({
      title: "New",
    });

    release();
    await settle();
    expect(titles("all")?.filter((title) => title === "New")).toHaveLength(1);
  });

  it("changes and replaces a todo in the list, the search and the detail", async () => {
    const { server, result, titles, holdServer } = await openScreen({ done: false });
    await waitFor(() => expect(titles("found")).toEqual(["Call Ann", "Buy milk"]));
    await waitFor(() => expect(result.current.detail.data).toEqual(milk));
    const release = holdServer();

    await act(() => result.current.replace.run({ id: milk.id, title: "Buy oat milk", done: false }));
    await settle();
    expect(titles("found")).toEqual(["Call Ann", "Buy oat milk"]);
    expect(result.current.detail.data).toMatchObject({ title: "Buy oat milk" });

    await act(() => result.current.update.run({ id: call.id, done: true }));
    await settle();
    // It no longer matches the search, and stays in the list.
    expect(titles("found")).toEqual(["Buy oat milk"]);
    expect(result.current.all.data?.at(0)).toMatchObject({ title: "Call Ann", done: true });

    release();
    await settle();
    expect(server.log).toEqual(expect.arrayContaining([`PUT /todos/${milk.id}`, `PATCH /todos/${call.id}`]));
    expect(server.stored.filter(({ done }) => done)).toHaveLength(2);
  });

  it("removes a todo from the lists, and keeps its detail on screen", async () => {
    const { server, result, titles, holdServer } = await openScreen({ text: "call" }, call.id);
    await waitFor(() => expect(titles("found")).toEqual(["Call Ann"]));
    await waitFor(() => expect(result.current.detail.data).toEqual(call));
    const release = holdServer();

    await act(() => result.current.remove.run({ id: call.id }));
    await settle();
    expect(titles("all")).toEqual(["Buy oats"]);
    expect(titles("found")).toEqual([]);
    expect(result.current.detail.data).toEqual(call);

    release();
    await settle();
    expect(server.stored).toEqual([oats, milk]);
  });

  it("takes a refused change back and reports it", async () => {
    const { server, messages, result, titles } = await openScreen();
    server.refusesChanges = true;

    await act(() => result.current.remove.run({ id: call.id }));
    await waitFor(() => expect(messages).toEqual(["The list is locked"]));

    await waitFor(() => expect(titles("all")).toEqual(["Call Ann", "Buy oats"]));
  });

  it("cannot show a todo in advance that the server will name", async () => {
    const { server, client } = await openScreen();
    const before = client.queryClient.getQueryData(client.api.todos.list.infiniteQueryKey());

    const created: Todo = await client.queryClient
      .getMutationCache()
      .build(client.queryClient, client.api.todos.create.mutationOptions())
      .execute({ body: { title: "Named by the server" } });

    expect(client.queryClient.getQueryData(client.api.todos.list.infiniteQueryKey())).toEqual(before);
    expect(server.stored).toContainEqual(created);
  });
});

describe("live changes", () => {
  it("show a todo that comes back where the server lists it, once", async () => {
    const { server, result, titles } = await openScreen({ text: "o" });
    await waitFor(() => expect(titles("found")).toEqual(["Buy oats"]));
    const announce = (index: number, title: string, createdAt: number): Promise<void> =>
      act(() => server.announce({ type: "todo.created.v1", todo: todo(index, { title, createdAt }) }));

    await announce(7, "Old", 0);
    await settle();
    // It is on a page of the list that is not loaded yet. The search has no further page.
    expect(titles("all")).toEqual(["Call Ann", "Buy oats"]);
    expect(titles("found")).toEqual(["Buy oats", "Old"]);

    await act(() => result.current.all.fetchNextPage());
    await waitFor(() => expect(titles("all")).toEqual(["Call Ann", "Buy oats", "Buy milk", "Old"]));

    await announce(8, "Between", 2);
    await announce(9, "Oldest", 0);
    await settle();
    expect(titles("all")).toEqual(["Call Ann", "Buy oats", "Between", "Buy milk", "Old", "Oldest"]);
  });

  it("leave the todos alone when something else changed", async () => {
    const { server, titles } = await openScreen();
    await act(() => server.announce({ type: "todos.changed.v1" }));
    await settle();
    expect(titles("all")).toEqual(["Call Ann", "Buy oats"]);
  });

  it("appear in the list, the search and the detail", async () => {
    const { server, result, titles } = await openScreen({ text: "buy" });
    await waitFor(() => expect(titles("found")).toEqual(["Buy oats", "Buy milk"]));
    await waitFor(() => expect(result.current.detail.data).toEqual(milk));

    await act(() => server.announce({ type: "todo.created.v1", todo: todo(4, { title: "Buy tea" }) }));
    await settle();
    expect(titles("all")).toEqual(["Buy tea", "Call Ann", "Buy oats"]);
    expect(titles("found")).toEqual(["Buy tea", "Buy oats", "Buy milk"]);

    await act(() => server.announce({ type: "todo.updated.v1", todo: { ...milk, title: "Get milk" } }));
    await settle();
    expect(titles("found")).toEqual(["Buy tea", "Buy oats"]);
    expect(result.current.detail.data).toMatchObject({ title: "Get milk" });

    await act(() => server.announce({ type: "todo.removed.v1", id: oats.id }));
    await settle();
    expect(titles("all")).toEqual(["Buy tea", "Call Ann"]);
    expect(titles("found")).toEqual(["Buy tea"]);
  });
});
