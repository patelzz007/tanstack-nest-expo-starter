import {
  contract,
  type GridAnalyticsGroupRow,
  type GridAnalyticsGroupsRequest,
  type GridAnalyticsResult,
  gridContract,
  type Page,
  parseOutput,
  type Todo,
} from "@repo/contracts";
import { z } from "zod";

import { errorOf, send, startApp, type TestApp } from "./support/test-app.js";

const { todoGrid } = gridContract;

/** The todos grouped by whether they are done, most todos first, every group closed, with these parts replaced. */
function byStatus(parts: Partial<GridAnalyticsGroupsRequest> = {}): GridAnalyticsGroupsRequest {
  return {
    kind: "groups",
    match: { filter: null, search: "" },
    levels: [{ field: "done", sort: [{ by: "rowCount", direction: "desc" }] }],
    measures: [],
    rowSorting: [{ field: "title", direction: "asc", nulls: "last" }],
    grandTotal: false,
    expansion: { default: "collapsed", except: [] },
    pageSizes: [10, 5],
    groupPageSizes: [],
    cursors: [],
    ...parts,
  };
}

/** The groups at the top of an answer. */
function topGroups(result: GridAnalyticsResult<Todo>): readonly GridAnalyticsGroupRow<Todo>[] {
  return result.kind === "groups" && result.children.kind === "groups" ? result.children.groups : [];
}

describe("the todos' analytics (e2e)", () => {
  let server: TestApp;
  let all: Todo[];

  beforeEach(async () => {
    server = await startApp();
    const page: Page<Todo> = parseOutput(contract.todos.list, (await send(`${server.origin}/todos?limit=100`, "GET")).json);
    all = page.data;
  });

  afterEach(async () => {
    await server.app.close();
  });

  /** Sends an analytics request. */
  const ask = (request: object): ReturnType<typeof send> =>
    send(`${server.origin}/todos/analytics`, "QUERY", z.json().parse(JSON.parse(JSON.stringify(request))));

  /** Reads the analytics. */
  const read = async (request: GridAnalyticsGroupsRequest): Promise<GridAnalyticsResult<Todo>> =>
    parseOutput(todoGrid.analytics, (await ask(request)).json);

  it("QUERY groups the todos by status on the server, with the count of each and the condition of its rows", async () => {
    const result = await read(byStatus());
    const done = all.filter((todo: Todo): boolean => todo.done).length;

    expect(result).toMatchObject({ kind: "groups", rowCount: all.length, childCount: 2, idField: "id", total: null });
    expect(topGroups(result).map(({ key, rowCount, children }) => ({ key, rowCount, children }))).toEqual([
      { key: { kind: "value", value: "false" }, rowCount: all.length - done, children: null },
      { key: { kind: "value", value: "true" }, rowCount: done, children: null },
    ]);
    expect(topGroups(result).at(1)?.conditions).toEqual([{ kind: "condition", field: "done", operator: "eq", value: true }]);
  });

  it("QUERY opens a group with a page of its todos in order, and goes on from its cursor", async () => {
    const open = byStatus({ expansion: { default: "collapsed", except: [[{ kind: "value", value: "true" }]] } });
    const first = topGroups(await read(open)).at(1)?.children;
    const titles = all
      .filter((todo: Todo): boolean => todo.done)
      .map(({ title }: Todo): string => title)
      .toSorted((left, right) => left.localeCompare(right, "en", { numeric: true, sensitivity: "base" }));
    if (first?.kind !== "rows" || first.nextCursor === null) throw new Error("The group has no next page");

    expect(first.rows.map(({ title }: Todo): string => title)).toEqual(titles.slice(0, 5));
    const cursors: GridAnalyticsGroupsRequest["cursors"] = [
      { path: [{ kind: "value", value: "true" }], cursor: first.nextCursor },
    ];
    const next = topGroups(await read({ ...open, cursors })).at(1)?.children;
    expect(next?.kind === "rows" ? next.rows.map(({ title }: Todo): string => title) : []).toEqual(titles.slice(5, 10));
  });

  it("QUERY refuses a field the todos cannot be grouped by, and a request the contract does not allow", async () => {
    const title = await ask(byStatus({ levels: [{ field: "title", sort: [] }] }));
    expect(title.status).toBe(400);
    expect(errorOf(title)).toMatchObject({
      code: "VALIDATION_FAILED",
      fieldErrors: { "body.levels.0.field": ["No column title can be grouped by"] },
    });

    const unbounded = await ask({ ...byStatus(), pageSizes: [100_000] });
    expect(unbounded.status).toBe(400);
    expect(errorOf(unbounded).code).toBe("VALIDATION_FAILED");
  });
});
