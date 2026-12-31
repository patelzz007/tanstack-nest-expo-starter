// @vitest-environment jsdom
import { type ApiClient, ApiProvider, createApiClient } from "@repo/query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { clientConfig, failure } from "../../test/fake-api.ts";
import { FakeTodoApi } from "../../test/fake-todo-api.ts";
import { todo, uuid } from "../../test/fixtures.ts";
import { AddTodo, EditTodo, FinishAll, TodoRow } from "../changes.tsx";
import { CountAll, LoadedCount } from "../helpers.tsx";
import { GrowingTodos, NumberedTodos } from "../lists.tsx";
import { LiveSign, LiveTitles } from "../live-updates.tsx";
import { registerTodoUpdates } from "../optimistic-updates.ts";
import { explain, findTodo, loadTodoPage } from "../outside-components.ts";
import { SearchedTodos, TodoPanel, TodoTitle } from "../reads.tsx";

/** Shows something with a client that talks to a fake API, as the app would with the real one. */
function open(
  content: ReactNode,
  server = new FakeTodoApi([todo(1), todo(2), todo(3)]),
): { server: FakeTodoApi; client: ApiClient; messages: string[] } {
  const messages: string[] = [];
  const client = createApiClient({
    ...clientConfig(server),
    onChangeFailed: ({ error }): void => void messages.push(error.message),
  });
  registerTodoUpdates(client);
  render(<ApiProvider client={client}>{content}</ApiProvider>);

  return { server, client, messages };
}

afterEach(cleanup);

describe("reads", () => {
  it("shows a todo, and a failure with a way to try again", async () => {
    const server = new FakeTodoApi([todo(1)]);
    server.reachable = false;
    open(<TodoTitle id={uuid(1)} />, server);

    expect((await screen.findByRole("alert")).textContent).toContain("The server could not be reached");
    server.reachable = true;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByRole("heading", { name: "Todo 1" })).toBeDefined();
  });

  it("waits in a Suspense, and searches with QUERY", async () => {
    const { server } = open(
      <>
        <TodoPanel id={uuid(1)} />
        <SearchedTodos text="2" />
      </>,
    );

    expect(await screen.findByRole("heading", { name: "Todo 1" })).toBeDefined();
    expect((await screen.findByRole("listitem")).textContent).toBe("Todo 2");
    expect(server.log).toContain("QUERY /todos/search?limit=20");
  });

  it("grows by cursor and turns numbered pages", async () => {
    const { server } = open(<GrowingTodos />);
    fireEvent.click(await screen.findByRole("button", { name: "Load more" }));
    await waitFor(() => expect(screen.getAllByRole("listitem")).toHaveLength(3));
    expect(server.log).toEqual(["GET /todos?limit=20", "GET /todos?limit=20&cursor=2"]);
    cleanup();

    const many = new FakeTodoApi(Array.from({ length: 12 }, (_, index) => todo(index + 1)));
    open(<NumberedTodos />, many);
    await waitFor(() => expect(screen.getAllByRole("listitem")).toHaveLength(10));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(screen.getAllByRole("listitem")).toHaveLength(2));
  });
});

describe("changes", () => {
  it("adds, ticks at once, and takes a refused change back with a message", async () => {
    const { server, client, messages } = open(<AddTodo />);
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    await waitFor(() => expect(server.stored).toHaveLength(4));
    cleanup();

    const read = client.api.todos.byId.queryOptions({ params: { id: uuid(1) } });
    await client.queryClient.prefetchQuery(read);
    render(
      <ApiProvider client={client}>
        <TodoRow todo={todo(1)} />
      </ApiProvider>,
    );
    server.refusesChanges = true;
    fireEvent.click(screen.getByRole("checkbox"));

    expect(client.queryClient.getQueryData(read.queryKey)?.done).toBe(true);
    await waitFor(() => expect(messages).toEqual(["The list is locked"]));
    expect(client.queryClient.getQueryData(read.queryKey)?.done).toBe(false);
  });

  it("shows the message of a field in the form", async () => {
    const server = new FakeTodoApi([todo(1)]);
    const { messages } = open(<EditTodo todo={todo(1)} onSaved={() => undefined} />, server);
    server.handler = () => failure("VALIDATION_FAILED", "Some fields are not valid", { "body.title": ["Enter a title"] });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect((await screen.findByRole("alert")).textContent).toBe("Enter a title");
    expect(messages).toEqual([]);
  });

  it("sends several as one request and reports them together", async () => {
    const { server } = open(<FinishAll todos={[todo(1), todo(2), todo(9)]} />);
    fireEvent.click(screen.getByRole("button", { name: "Finish all" }));

    expect(await screen.findByText("1 of 3 were not saved")).toBeDefined();
    expect(server.requests.map(({ path }) => path)).toEqual(["/batch"]);
  });
});

describe("live updates and helpers", () => {
  it("follows what others change", async () => {
    const { server } = open(
      <>
        <LiveSign />
        <LiveTitles />
        <LoadedCount />
      </>,
    );
    expect(await screen.findByText("Live")).toBeDefined();
    expect(await screen.findByText("Todo 3, Todo 2")).toBeDefined();
    expect(screen.getByText("2 loaded")).toBeDefined();

    server.announce({ type: "todo.updated.v1", todo: todo(3, { title: "Changed" }) });
    expect(await screen.findByText("Changed, Todo 2")).toBeDefined();
  });

  it("runs work of several calls", async () => {
    open(<CountAll />);
    fireEvent.click(screen.getByRole("button", { name: "Count" }));
    expect(await screen.findByRole("button", { name: "3 in total" })).toBeDefined();
  });
});

describe("outside components", () => {
  it("fills the cache for a page, and finds a todo or nothing", async () => {
    const { client } = open(null);
    await loadTodoPage(client, uuid(1));

    expect(client.queryClient.getQueryData(client.api.todos.byId.queryKey({ params: { id: uuid(1) } }))).toEqual(todo(1));
    expect(await findTodo(client, uuid(2))).toEqual(todo(2));
    expect(await findTodo(client, uuid(9))).toBeUndefined();
  });

  it("explains a failure", async () => {
    const { client, server } = open(null);
    server.handler = () => failure("INTERNAL_ERROR");
    const error = await client.api.health.check.call().catch(explain);
    expect(error).toBe("Something went wrong. Mention request-1 when you report it.");
  });
});
