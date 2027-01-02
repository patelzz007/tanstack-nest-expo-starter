// The fake todos API's grid endpoints (#51), through the package's own adapters, as an app's tests use them: pages of
// a grid query, counts, the CSV export, and bulk changes that are all or none.

import { type GridQuery, type GridSelectionScope, type TodoChange } from "@repo/contracts";
import type { GridCommandBase } from "@repo/ui-kit-logic";
import { describe, expect, it } from "vite-plus/test";

import { clientConfig } from "../../../test/fake-api.js";
import { FakeTodoApi } from "../../../test/fake-todo-api.js";
import { todo, uuid } from "../../../test/fixtures.js";
import { createApiClient } from "../../api-client.js";
import { createGridCommandAdapter, gridBulkChange } from "../grid-command-adapter.js";
import { createGridFacetAdapter } from "../grid-facet-adapter.js";
import { createGridQueryAdapter, gridEndpointSource } from "../grid-query-adapter.js";

interface Bulk extends GridCommandBase<"bulk"> {
  readonly selection: GridSelectionScope;
  readonly remove: boolean;
}

const query = (changes: Partial<GridQuery> = {}): GridQuery => ({
  sorting: [],
  filter: null,
  search: "",
  pagination: { kind: "offset", pageIndex: 0, pageSize: 10 },
  grouping: [],
  ...changes,
});

/** A fake API with three todos, the second done and the third locked, and the client's grid ports over it. */
function setUp() {
  const api = new FakeTodoApi([todo(1), todo(2, { done: true }), todo(3, { locked: true })]);
  const client = createApiClient(clientConfig(api));
  const rows = createGridQueryAdapter(
    client,
    gridEndpointSource((calls) => calls.todoGrid.page, { prefetchNext: false, retry: 0 }),
  );
  const facets = createGridFacetAdapter(client, (calls) => calls.todoGrid.facets, { retry: 0 });
  const commands = createGridCommandAdapter<Bulk>(client, (calls, command) => [
    command.remove
      ? gridBulkChange(calls.todoGrid.remove, { body: { selection: command.selection } })
      : gridBulkChange(calls.todoGrid.update, { body: { selection: command.selection, changes: { done: true } } }),
  ]);
  const changes: TodoChange[] = [];
  const announce = api.announce.bind(api);
  api.announce = (change: TodoChange): void => {
    changes.push(change);
    announce(change);
  };
  return { api, client, rows, facets, commands, changes };
}

const bulk = (selection: GridSelectionScope, remove = false): Bulk => ({
  type: "bulk",
  commandId: "b1",
  selection,
  remove,
});

describe("the fake todos API's grid endpoints", () => {
  it("answers a page of a grid query, as the API runs it, and keeps the queries it was asked", async () => {
    const { api, rows } = setUp();
    const done = query({
      filter: { kind: "group", combinator: "and", children: [{ kind: "condition", field: "done", operator: "eq", value: true }] },
    });
    expect(await rows.load(done, {})).toEqual({
      ok: true,
      value: { rows: [todo(2, { done: true })], total: 1, nextCursor: null },
    });
    expect(await rows.load(query({ search: "todo 3" }), {})).toMatchObject({ ok: true, value: { total: 1 } });
    expect(api.gridQueries).toEqual([done, query({ search: "todo 3" })]);
  });

  it("refuses a page a cursor cannot give, as the API does", async () => {
    const { rows } = setUp();
    const result = await rows.load(query({ pagination: { kind: "cursor", cursor: "nowhere", pageSize: 10 } }), {});
    expect(result.ok).toBe(false);
  });

  it("counts each field's values, leaving its own conditions out", async () => {
    const { facets } = setUp();
    const filter = {
      kind: "group",
      combinator: "and",
      children: [{ kind: "condition", field: "done", operator: "eq", value: true }],
    } satisfies GridQuery["filter"];
    expect(await facets.facets({ match: { filter, search: "" }, fields: ["done"] }, {})).toEqual({
      ok: true,
      value: {
        facets: [
          {
            field: "done",
            values: [
              { value: false, count: 2 },
              { value: true, count: 1 },
            ],
            otherCount: 0,
          },
        ],
      },
    });
  });

  it("exports the matching todos as a CSV file with the columns asked for", async () => {
    const { client } = setUp();
    const file = await client.api.todoGrid.export.call({
      body: { sorting: [], filter: null, search: "", columns: [{ field: "title", header: "Title" }], timeZone: "UTC" },
    });
    expect(file).toMatchObject({ mediaType: "text/csv" });
    expect(file.text.split("\n")).toEqual(["Title", "Todo 3", "Todo 2", "Todo 1"]);
  });

  it("changes every selected todo and announces each, or refuses them all when one is locked", async () => {
    const { commands, changes } = setUp();
    const picked = bulk({ kind: "explicit", ids: [uuid(1), uuid(2)] });
    expect(await commands.execute(picked, {})).toEqual({ kind: "applied", commandId: "b1" });
    expect(changes.map((change) => change.type)).toEqual(["todo.updated.v1", "todo.updated.v1"]);

    const everything = bulk({ kind: "all-matching", match: { filter: null, search: "" }, excluded: [], expectedCount: 3 });
    expect(await commands.execute(everything, {})).toMatchObject({ kind: "rejected" });
    expect(changes).toHaveLength(2);
  });

  it("removes what an all-matching selection counted, less the rows left out", async () => {
    const { api, commands, changes } = setUp();
    const most = bulk({ kind: "all-matching", match: { filter: null, search: "" }, excluded: [uuid(3)], expectedCount: 2 }, true);
    expect(await commands.execute(most, {})).toEqual({ kind: "applied", commandId: "b1" });
    expect(changes.map((change) => change.type)).toEqual(["todo.removed.v1", "todo.removed.v1"]);
    expect(api.stored.map((found) => found.id)).toEqual([uuid(3)]);
  });

  it("reports a conflict when a selection no longer names what it counted, and refuses every change when locked", async () => {
    const { api, commands } = setUp();
    expect(await commands.execute(bulk({ kind: "explicit", ids: [uuid(9)] }), {})).toMatchObject({ kind: "conflict" });
    const stale = bulk({ kind: "all-matching", match: { filter: null, search: "" }, excluded: [], expectedCount: 7 });
    expect(await commands.execute(stale, {})).toMatchObject({ kind: "conflict" });
    api.refusesChanges = true;
    expect(await commands.execute(bulk({ kind: "explicit", ids: [uuid(1)] }), {})).toMatchObject({ kind: "rejected" });
  });
});

describe("the fake todos API's grid fields", () => {
  it("sorts and filters by when a todo was added or changed and whether it is locked", async () => {
    const { rows } = setUp();
    const locked = query({
      sorting: [
        { field: "createdAt", direction: "asc", nulls: "last" },
        { field: "updatedAt", direction: "asc", nulls: "last" },
      ],
      filter: {
        kind: "group",
        combinator: "and",
        children: [{ kind: "condition", field: "locked", operator: "eq", value: false }],
      },
    });
    const result = await rows.load(locked, {});
    expect(result.ok ? result.value.rows.map((found) => found.id) : []).toEqual([uuid(1), uuid(2)]);
  });
});

describe("the fake todos API's bulk changes on a match it cannot read", () => {
  it("refuses it as the API does: the match names a field the grid does not have", async () => {
    const { commands } = setUp();
    const unread = bulk({
      kind: "all-matching",
      match: {
        filter: { kind: "group", combinator: "and", children: [{ kind: "condition", field: "nope", operator: "eq", value: 1 }] },
        search: "",
      },
      excluded: [],
      expectedCount: 1,
    });
    expect(await commands.execute(unread, {})).toMatchObject({ kind: "rejected" });
  });
});
