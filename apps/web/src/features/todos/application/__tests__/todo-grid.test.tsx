import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { todo } from "../../../../../../../packages/query/test/fixtures";
import { DemoApi } from "../../../../../../../packages/query/test/stub-api";
import { createTodoClient } from "../../../../../test/todos/client";
import { providersOf } from "../../../../../test/todos/providers";
import { type TodoGridPorts, useTodoGridPorts } from "../todo-grid";
import { FIRST_TODO_GRID_QUERY } from "../todo-grid-query";

const milk = todo(1, { title: "Buy milk" });

/** The ports of the grid on a fake API. */
function ports(): { server: DemoApi; result: { current: TodoGridPorts } } {
  const server = new DemoApi([milk]);
  const { result } = renderHook(() => useTodoGridPorts(), { wrapper: providersOf(createTodoClient(server).client) });
  return { server, result };
}

afterEach(cleanup);

describe("the grid's ports", () => {
  it("refuse a bulk action the API does not know, and send nothing", async () => {
    const { server, result } = ports();

    const answer = await result.current.commands.execute(
      { type: "row.bulk-action", commandId: "c1", actionId: "archive", target: { kind: "rows", rowIds: [milk.id] } },
      {},
    );

    expect(answer.kind).toBe("rejected");
    expect(server.log.filter((line) => line.includes("/todos/grid/"))).toEqual([]);
  });

  it("export without a signal, as a CSV file of the columns the API can export", async () => {
    const { server, result } = ports();

    const { file } = await result.current.serverExport({
      query: FIRST_TODO_GRID_QUERY,
      columnIds: ["title", "colour"],
      fileName: "todos",
      signal: undefined,
    });

    expect(file.name).toBe("todos.csv");
    expect(new TextDecoder().decode(file.bytes)).toBe("Title\nBuy milk");
    expect(server.calls.find(({ path }) => path === "/todos/grid/export")?.body).toMatchObject({
      columns: [{ field: "title", header: "Title" }],
    });
  });

  it("stay the same from render to render, so the grid follows one read port", () => {
    const { result, rerender } = renderHook(() => useTodoGridPorts(), {
      wrapper: providersOf(createTodoClient(new DemoApi([milk])).client),
    });
    const first = result.current;

    rerender();

    expect(result.current).toBe(first);
  });

  it("read the page the route prefetched without loading it, and watch it read again when it is out of date", async () => {
    const server = new DemoApi([milk]);
    const { client } = createTodoClient(server);
    await client.queryClient.prefetchQuery(client.api.todoGrid.page.queryOptions({ body: FIRST_TODO_GRID_QUERY }, {}));
    const { result } = renderHook(() => useTodoGridPorts(), { wrapper: providersOf(client) });
    const { source } = result.current;

    expect(source.peek?.(FIRST_TODO_GRID_QUERY)?.rows).toEqual([milk]);
    const seen: string[][] = [];
    const watch = source.watch?.(FIRST_TODO_GRID_QUERY, (snapshot) => {
      seen.push((snapshot.page?.rows ?? []).map((row) => row.title));
    });
    server.announce({ type: "todo.updated.v1", todo: { ...milk, title: "Buy more milk" } });
    await client.queryClient.invalidateQueries({ queryKey: client.api.todoGrid.pathKey() });

    await waitFor(() => expect(seen.at(-1)).toEqual(["Buy more milk"]));
    watch?.close();
  });
});
