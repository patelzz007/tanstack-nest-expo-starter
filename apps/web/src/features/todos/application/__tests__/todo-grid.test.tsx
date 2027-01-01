import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { todo } from "../../../../../../../packages/query/test/fixtures";
import { createTodoClient } from "../../../../../test/todos/client";
import { FakeTodoGridApi } from "../../../../../test/todos/fake-todo-grid-api";
import { providersOf } from "../../../../../test/todos/providers";
import { type TodoGridPorts, useReloadTodoGrid, useTodoGridPorts, useTodoGridRevision } from "../todo-grid";
import { FIRST_TODO_GRID_QUERY } from "../todo-grid-query";

const milk = todo(1, { title: "Buy milk" });

/** The ports of the grid on a fake API. */
function ports(revision = 0): { server: FakeTodoGridApi; result: { current: TodoGridPorts } } {
  const server = new FakeTodoGridApi([milk]);
  const { result } = renderHook(() => useTodoGridPorts(revision), { wrapper: providersOf(createTodoClient(server).client) });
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

  it("make a new read port for each revision, and keep the others", () => {
    const server = new FakeTodoGridApi([milk]);
    const { result, rerender } = renderHook(({ revision }) => useTodoGridPorts(revision), {
      initialProps: { revision: 0 },
      wrapper: providersOf(createTodoClient(server).client),
    });
    const first = result.current;

    rerender({ revision: 1 });

    expect(result.current.source).not.toBe(first.source);
    expect(result.current.source.revision).toBe(1);
    expect(result.current.commands).toBe(first.commands);
  });
});

describe("reloading", () => {
  it("does nothing outside the todos page", () => {
    const { result } = renderHook(() => useReloadTodoGrid());

    expect(result.current()).toBeUndefined();
  });

  it("moves the revision on once the cached pages are out of date", async () => {
    const { result } = renderHook(() => useTodoGridRevision(), {
      wrapper: providersOf(createTodoClient(new FakeTodoGridApi([])).client),
    });

    result.current.reload();

    await waitFor(() => expect(result.current.revision).toBe(1));
  });
});
