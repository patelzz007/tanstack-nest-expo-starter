import type { GridFilterGroup } from "@repo/contracts";
import type { GridBulkActionCommand } from "@repo/query";
import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { FakeTodoApi } from "../../../../../../../packages/query/test/fake-todo-api";
import { todo } from "../../../../../../../packages/query/test/fixtures";
import { createTodoClient } from "../../../../../test/todos/client";
import { providersOf } from "../../../../../test/todos/providers";
import { selectionScopeOf, TODO_STATUS_ACTIONS, useTodoAnalyticsPorts } from "../todo-analytics";

const milk = todo(1, { title: "Buy milk", done: true });
const oats = todo(2, { title: "Buy oats" });

/** A bulk command for the picked todos. */
function picked(actionId: string, rowIds: readonly string[]): GridBulkActionCommand {
  return { type: "row.bulk-action", commandId: `c-${actionId}`, actionId, target: { kind: "rows", rowIds } };
}

describe("selectionScopeOf", () => {
  it("names picked todos by id, and every matching todo by its match, with the count the person confirmed", () => {
    expect(selectionScopeOf({ kind: "rows", rowIds: ["1", "2"] })).toEqual({ kind: "explicit", ids: ["1", "2"] });
    const filter: GridFilterGroup = {
      kind: "group",
      combinator: "and",
      children: [{ kind: "condition", field: "done", operator: "eq", value: false }],
    };
    expect(
      selectionScopeOf({ kind: "all-matching", queryKey: "q", filter, search: "milk", excludedRowIds: ["3"], count: 4 }),
    ).toEqual({
      kind: "all-matching",
      match: { filter, search: "milk" },
      excluded: ["3"],
      expectedCount: 4,
    });
    expect(
      selectionScopeOf({ kind: "all-matching", queryKey: "q", filter: null, search: "", excludedRowIds: [], count: null }),
    ).toEqual({
      kind: "all-matching",
      match: { filter: null, search: "" },
      excluded: [],
      expectedCount: 0,
    });
  });
});

describe("useTodoAnalyticsPorts", () => {
  it("marks the picked todos to do in one call, and refuses an action it does not know", async () => {
    const server = new FakeTodoApi([milk, oats]);
    const { client } = createTodoClient(server);
    const { result } = renderHook(() => useTodoAnalyticsPorts(), { wrapper: providersOf(client) });

    const done = await result.current.commands.execute(picked(TODO_STATUS_ACTIONS.toDo, [milk.id]), {});
    expect(done.kind).toBe("applied");
    await waitFor(() => expect(server.calls.some(({ path }) => path === "/todos/grid/update")).toBe(true));
    expect(server.calls.find(({ path }) => path === "/todos/grid/update")?.body).toEqual({
      selection: { kind: "explicit", ids: [milk.id] },
      changes: { done: false },
    });

    const unknown = await result.current.commands.execute(picked("archive", [oats.id]), {});
    expect(unknown).toMatchObject({ kind: "rejected", commandId: "c-archive" });
  });
});
