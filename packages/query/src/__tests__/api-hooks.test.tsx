// @vitest-environment jsdom
import { contract, defineUpload, item, type Page, type Todo } from "@repo/contracts";
import { act, cleanup, render, renderHook, screen, waitFor } from "@testing-library/react";
import { Component, type ReactNode, Suspense } from "react";
import { afterEach, describe, expect, expectTypeOf, it } from "vite-plus/test";
import { z } from "zod";

import { clientConfig, FakeApi, failure, type Handler, hold, success } from "../../test/fake-api.js";
import { FakeStream } from "../../test/fake-stream.js";
import { page, todo, uuid } from "../../test/fixtures.js";
import { withStandardAdapters } from "../adapters/standard.js";
import { createApiClient } from "../api-client.js";
import { api } from "../api-hooks.js";
import { ApiProvider } from "../api-provider.js";
import { ApiClientContext } from "../client-context.js";
import { type ApiClient, BROWSER_MODE, createClientParts } from "../client-parts.js";
import { type CommandContext, uploadCalls } from "../commands/command-calls.js";
import { hooksFor } from "../hooks.js";
import { joinPages, type Pages } from "../queries/query-calls.js";
import { useApiInfiniteQuery, useApiQuery, useApiSuspenseQuery } from "../queries/use-api-query.js";
import type { SubscriptionStatus } from "../queries/use-subscription.js";
import type { RequestError } from "../request-error.js";

const { todos } = contract;
const ID = uuid(1);
const params = { id: ID };

/** A client on a fake API, and the provider to render hooks in. */
function setUp(handler: Handler): { server: FakeApi; client: ApiClient; wrapper: (props: { children: ReactNode }) => ReactNode } {
  const server = new FakeApi(handler);
  const client = createApiClient(clientConfig(server));
  return { server, client, wrapper: ({ children }) => <ApiProvider client={client}>{children}</ApiProvider> };
}

afterEach(cleanup);

describe("api", () => {
  it("has hooks for every endpoint of the contract", () => {
    expect(Object.entries(api).map(([resource, actions]) => [resource, Object.keys(actions)])).toEqual(
      Object.entries(contract).map(([resource, actions]) => [resource, Object.keys(actions)]),
    );
  });

  it("calls the endpoint that a hook is named after", async () => {
    const { server, wrapper } = setUp(() => failure("NOT_FOUND"));
    const { result } = renderHook(
      () => ({
        reads: [
          api.health.check.useQuery({}, { batch: false }),
          api.todos.byId.useQuery({ params }, { batch: false }),
          api.todos.list.useQuery({}, { batch: false }),
          api.todos.search.useInfiniteQuery({ body: { text: "milk" } }, { batch: false }),
        ],
        live: api.todos.changes.useSubscription(),
        create: api.todos.create.useMutation(),
        replace: api.todos.replace.useMutation(),
        update: api.todos.update.useMutation(),
        remove: api.todos.remove.useMutation(),
      }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.reads.every(({ isError }) => isError)).toBe(true));
    await waitFor(() => expect(result.current.live.status).toBe("failed"));
    expect(server.log.toSorted()).toEqual([
      "GET /health",
      `GET /todos/${ID}`,
      "GET /todos/changes",
      "GET /todos?limit=20",
      "QUERY /todos/search?limit=20",
    ]);

    const { create, replace, update, remove } = result.current;
    await act(() => expect(create.mutateAsync({ body: { title: "Milk" } })).rejects.toThrow("Refused"));
    await act(() => expect(replace.mutateAsync({ params, body: { title: "Milk", done: true } })).rejects.toThrow("Refused"));
    await act(() => expect(update.mutateAsync({ params, body: { done: true } })).rejects.toThrow("Refused"));
    await act(() => expect(remove.mutateAsync({ params })).rejects.toThrow("Refused"));
    const changes = server.log.filter((line) => !/^(?:GET|QUERY) /.test(line));
    expect(changes).toEqual(["POST /todos", `PUT /todos/${ID}`, `PATCH /todos/${ID}`, `DELETE /todos/${ID}`]);
  });

  it("reads page by page, and gives the items as one array", async () => {
    const { wrapper } = setUp(({ path }) =>
      success(todos.list, path.includes("cursor=second") ? page([todo(2)]) : page([todo(1)], "second")),
    );
    const { result } = renderHook(() => api.todos.list.useInfiniteQuery({}, { select: joinPages }), { wrapper });
    await waitFor(() => expect(result.current.hasNextPage).toBe(true));

    await act(() => result.current.fetchNextPage());

    await waitFor(() => expect(result.current.data).toEqual([todo(1), todo(2)]));
  });

  it("keeps the functions of a change the same between renders", () => {
    const { wrapper } = setUp(() => failure("NOT_FOUND"));
    const { result, rerender } = renderHook(() => api.todos.update.useMutation({ toast: false }), { wrapper });
    const { mutate } = result.current;

    rerender();

    expect(result.current.mutate).toBe(mutate);
  });

  it("listens to a stream", async () => {
    const stream = new FakeStream();
    const { wrapper } = setUp(() => stream.response);
    const events: string[] = [];
    const { result } = renderHook(
      () => api.todos.changes.useSubscription({}, { onData: ({ type }): void => void events.push(type) }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.status).toBe("open"));

    act(() => stream.send({ type: "todo.created.v1", todo: todo(1) }));

    await waitFor(() => expect(events).toEqual(["todo.created.v1"]));
  });
});

describe("useSuspenseQuery", () => {
  /** Shows what the nearest boundary caught. */
  class Boundary extends Component<{ readonly children: ReactNode }, { readonly message: string | undefined }> {
    public override readonly state = { message: undefined };

    /** Remembers why it failed. */
    public static getDerivedStateFromError({ message }: Error): { message: string } {
      return { message };
    }

    public override render(): ReactNode {
      return this.state.message ?? this.props.children;
    }
  }

  /** Shows the title of a todo once it is there. */
  function Title(): string {
    return api.todos.byId.useSuspenseQuery({ params }).data.title;
  }

  it.each([
    { name: "waits for the data", answer: () => success(todos.byId, todo(1)), shows: "Todo 1" },
    { name: "hands a failure to the error boundary", answer: () => failure("NOT_FOUND", "Gone"), shows: "Gone" },
  ])("$name", async ({ answer, shows }) => {
    const gate = hold<undefined>();
    const { wrapper } = setUp(async () => {
      await gate.promise;
      return answer();
    });
    // React writes what a boundary caught to the console as well.
    const { container } = render(
      <Boundary>
        <Suspense fallback="Loading">
          <Title />
        </Suspense>
      </Boundary>,
      { wrapper, onCaughtError: () => undefined },
    );
    expect(container.textContent).toBe("Loading");

    await act(async () => gate.resolve(undefined));

    expect(await screen.findByText(shows)).toBeDefined();
  });
});

describe("keepPrevious", () => {
  it("shows the result of the input before, until there is a new one", async () => {
    const { wrapper } = setUp(({ path }) => success(todos.byId, todo(path.endsWith(uuid(2)) ? 2 : 1)));
    const { result, rerender } = renderHook(
      ({ id, keepPrevious }: { id: string; keepPrevious: boolean }) =>
        api.todos.byId.useQuery({ params: { id } }, { keepPrevious }),
      { wrapper, initialProps: { id: uuid(1), keepPrevious: true } },
    );
    await waitFor(() => expect(result.current.data).toEqual(todo(1)));

    rerender({ id: uuid(2), keepPrevious: true });
    expect(result.current).toMatchObject({ data: todo(1), isPlaceholderData: true });
    await waitFor(() => expect(result.current).toMatchObject({ data: todo(2), isPlaceholderData: false }));

    rerender({ id: uuid(3), keepPrevious: false });
    expect(result.current.data).toBeUndefined();
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
  });

  it("works for a list that grows page by page", async () => {
    const { wrapper } = setUp(({ body }) => success(todos.search, page([todo(JSON.stringify(body).includes("two") ? 2 : 1)])));
    const { result, rerender } = renderHook(
      (text: string) => api.todos.search.useInfiniteQuery({ body: { text } }, { select: joinPages, keepPrevious: true }),
      { wrapper, initialProps: "one" },
    );
    await waitFor(() => expect(result.current.data).toEqual([todo(1)]));

    rerender("two");

    expect(result.current).toMatchObject({ data: [todo(1)], isPlaceholderData: true });
    await waitFor(() => expect(result.current.data).toEqual([todo(2)]));
  });
});

describe("useApiQuery", () => {
  it("changes endpoints with the input, and keeps the previous result meanwhile", async () => {
    const { server, wrapper } = setUp(({ path }) =>
      path.startsWith("/todos/search") ? success(todos.search, page([todo(2)])) : success(todos.list, page([todo(1), todo(2)])),
    );
    const options = { keepPrevious: true, select: ({ data }: Page<Todo>): number => data.length };
    const { result, rerender } = renderHook(
      (text: string) =>
        useApiQuery((calls) =>
          text === "" ? calls.todos.list.queryOptions({}, options) : calls.todos.search.queryOptions({ body: { text } }, options),
        ),
      { wrapper, initialProps: "" },
    );
    await waitFor(() => expect(result.current.data).toBe(2));

    rerender("milk");

    expect(result.current).toMatchObject({ data: 2, isPlaceholderData: true });
    await waitFor(() => expect(result.current.data).toBe(1));
    expect(server.log).toEqual(["GET /todos?limit=20", "QUERY /todos/search?limit=20"]);
    expectTypeOf(result.current.data).toEqualTypeOf<number | undefined>();
  });

  it("does the same for lists that grow page by page", async () => {
    const { server, wrapper } = setUp(() => success(todos.list, page([todo(1)])));
    const { result } = renderHook(() => useApiInfiniteQuery((calls) => calls.todos.list.infiniteQueryOptions()), { wrapper });

    await waitFor(() => expect(result.current.data?.pages).toEqual([page([todo(1)])]));
    expect(server.log).toEqual(["GET /todos?limit=20"]);
  });

  it("waits for the data before it renders, for what a screen cannot show without", async () => {
    const { wrapper } = setUp(() => success(todos.list, page([todo(1), todo(2)])));
    /** Shows how many todos there are, once they are in. */
    function Count(): string {
      return String(useApiSuspenseQuery((calls) => calls.todos.list.queryOptions({})).data.length);
    }
    render(<Suspense fallback="waiting">{<Count />}</Suspense>, { wrapper });

    expect(screen.getByText("waiting")).toBeDefined();
    expect(await screen.findByText("2")).toBeDefined();
  });
});

describe("the hook of an upload", () => {
  const avatar = defineUpload({
    path: "/people/:id/avatar",
    input: { params: z.object({ id: z.uuid() }) },
    file: { mimeTypes: ["image/png"], maxBytes: 10 },
    output: item(z.object({ url: z.string() })),
  });

  it("sends the file and the input", async () => {
    const server = new FakeApi(() => success(avatar, { url: "/a.png" }));
    const { client, runtime } = createClientParts(withStandardAdapters(clientConfig(server)), BROWSER_MODE);
    const calls = uploadCalls(runtime, ["people", "avatar"], avatar);
    const useUpload = hooksFor(ApiClientContext).command(() => calls).useMutation;
    const { result } = renderHook(() => useUpload(), {
      wrapper: ({ children }) => <ApiProvider client={client}>{children}</ApiProvider>,
    });

    await act(() => result.current.mutateAsync({ params, file: new File(["png"], "me.png", { type: "image/png" }) }));

    expect(server.log).toEqual([`POST /people/${ID}/avatar`]);
    await waitFor(() => expect(result.current.data).toEqual({ url: "/a.png" }));
  });
});

describe("types", () => {
  type Todos = (typeof api)["todos"];

  it("refuses wrong calls", () => {
    type ById = Parameters<Todos["byId"]["useQuery"]>;

    expectTypeOf<[{ params: { id: string } }]>().toExtend<ById>();
    expectTypeOf<[]>().not.toExtend<ById>();
    expectTypeOf<[{ params: { id: number } }]>().not.toExtend<ById>();
    expectTypeOf<[{ params: { id: string } }, { retry: boolean }]>().not.toExtend<ById>();
    expectTypeOf<[]>().not.toExtend<Parameters<Todos["search"]["useInfiniteQuery"]>>();
    expectTypeOf<[]>().toExtend<Parameters<Todos["list"]["useInfiniteQuery"]>>();
    // A suspended component has nothing to show in the meantime, and cannot decide not to fetch.
    expectTypeOf<[{ params: { id: string } }, { enabled: boolean }]>().not.toExtend<
      Parameters<Todos["byId"]["useSuspenseQuery"]>
    >();
    expectTypeOf<Todos["byId"]>().not.toHaveProperty("useMutation");
    expectTypeOf<Todos["byId"]>().not.toHaveProperty("useInfiniteQuery");
    expectTypeOf<Todos["create"]>().not.toHaveProperty("useQuery");
    expectTypeOf<Todos["changes"]>().not.toHaveProperty("useQuery");
    expectTypeOf<Todos>().not.toHaveProperty("rename");
  });

  it("carries the types of the contract into the results", () => {
    /** Never called: only its types matter. */
    const useEverything = (): void => {
      const one = api.todos.byId.useQuery({ params });
      const title = api.todos.byId.useQuery({ params }, { select: (found) => found.title });
      const loaded = api.todos.byId.useSuspenseQuery({ params });
      const list = api.todos.list.useInfiniteQuery();
      const items = api.todos.list.useInfiniteQuery({}, { select: joinPages });
      const count = api.todos.list.useInfiniteQuery({}, { select: ({ pages }) => pages.length });
      const update = api.todos.update.useMutation();
      const live = api.todos.changes.useSubscription();

      expectTypeOf(one.data).toEqualTypeOf<Todo | undefined>();
      expectTypeOf(one.error).toEqualTypeOf<RequestError | null>();
      expectTypeOf(title.data).toEqualTypeOf<string | undefined>();
      expectTypeOf(loaded.data).toEqualTypeOf<Todo>();
      expectTypeOf(list.data).toEqualTypeOf<Pages<Page<Todo>> | undefined>();
      expectTypeOf(items.data).toEqualTypeOf<Todo[] | undefined>();
      expectTypeOf(count.data).toEqualTypeOf<number | undefined>();
      expectTypeOf(update.data).toEqualTypeOf<Todo | undefined>();
      expectTypeOf(update.error).toEqualTypeOf<RequestError | null>();
      expectTypeOf(update.context).toEqualTypeOf<CommandContext | undefined>();
      expectTypeOf(update.mutate).parameter(0).toEqualTypeOf<{
        params: { id: string };
        body: { title?: string | undefined; done?: boolean | undefined };
      }>();
      expectTypeOf(live.status).toEqualTypeOf<SubscriptionStatus>();
    };
    expectTypeOf(useEverything).returns.toEqualTypeOf<void>();
  });
});
