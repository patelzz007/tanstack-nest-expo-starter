import type { GridCellEditCommand, GridCommandPort } from "@repo/query";
import { gridCellEditCommand } from "@repo/ui-kit-logic";
import { cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { failure } from "../../../../../../../packages/query/test/fake-api";
import { FakeTodoApi } from "../../../../../../../packages/query/test/fake-todo-api";
import { todo } from "../../../../../../../packages/query/test/fixtures";
import { createTodoClient } from "../../../../../test/todos/client";
import { providersOf } from "../../../../../test/todos/providers";
import { useTodoTitleEdits } from "../todo-title-edits";

const milk = todo(1, { title: "Buy milk" });

/** A cell edit of `milk`'s `columnId` to `value`. */
function edit(columnId: string, value: string | number): GridCellEditCommand {
  return gridCellEditCommand("c1", { cell: { rowId: milk.id, columnId }, previous: milk.title, value, origin: "edit" });
}

/** The title edits on a fake API, and that API. */
function titleEdits(): { server: FakeTodoApi; edits: GridCommandPort<GridCellEditCommand> } {
  const server = new FakeTodoApi([milk]);
  const { result } = renderHook(() => useTodoTitleEdits(), { wrapper: providersOf(createTodoClient(server).client) });
  return { server, edits: result.current };
}

afterEach(cleanup);

describe("the title edits", () => {
  it("change the todo's title on the API, without the spaces around it", async () => {
    const { server, edits } = titleEdits();

    expect((await edits.execute(edit("title", "  Buy oat milk "), {})).kind).toBe("applied");
    expect(server.calls.find(({ method }) => method === "PATCH")?.body).toEqual({ title: "Buy oat milk" });
  });

  it("put the API's refusal of the title on the title's cell", async () => {
    const { server, edits } = titleEdits();
    server.handler = (): Response => failure("VALIDATION_FAILED", "Refused", { "body.title": ["Enter a title"] });

    expect(await edits.execute(edit("title", "Buy oat milk"), {})).toMatchObject({
      kind: "rejected",
      issues: [{ rowId: milk.id, columnId: "title", message: "Enter a title" }],
    });
  });

  it.each([
    { columnId: "done", value: "yes" },
    { columnId: "title", value: 7 },
    { columnId: "title", value: " " },
  ])("send nothing for $columnId set to $value", async ({ columnId, value }) => {
    const { server, edits } = titleEdits();

    expect((await edits.execute(edit(columnId, value), {})).kind).toBe("rejected");
    expect(server.log.filter((line) => line.startsWith("PATCH"))).toEqual([]);
  });
});
