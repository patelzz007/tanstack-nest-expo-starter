import {
  contract,
  type GridFilterGroup,
  type GridPage,
  type GridQuery,
  gridContract,
  type Page,
  parseOutput,
  type Todo,
} from "@repo/contracts";
import { z } from "zod";

import { errorOf, send, startApp, type TestApp } from "./support/test-app.js";

const { todoGrid } = gridContract;

/** A query of the first page of 50 todos, with these parts replaced. */
function gridQuery(parts: Partial<GridQuery> = {}): GridQuery {
  return {
    sorting: [],
    filter: null,
    search: "",
    pagination: { kind: "cursor", cursor: null, pageSize: 50 },
    grouping: [],
    ...parts,
  };
}

describe("the todos' grid (e2e)", () => {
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

  /** Sends a grid query. */
  const ask = (query: object): ReturnType<typeof send> =>
    send(`${server.origin}/todos/grid`, "QUERY", z.json().parse(JSON.parse(JSON.stringify(query))));

  /** Reads one page of the grid. */
  const readPage = async (query: GridQuery): Promise<GridPage<Todo>> => parseOutput(todoGrid.page, (await ask(query)).json);

  it("QUERY reads every todo with the total, the newest first when no other order is asked", async () => {
    const page = await readPage(gridQuery());
    const ids = all
      .toSorted((left, right): number => right.createdAt - left.createdAt || left.id.localeCompare(right.id, "en"))
      .map(({ id }) => id);

    expect(page.total).toBe(30);
    expect(page.rows.map(({ id }) => id)).toEqual(ids);
    expect(page.nextCursor).toBeNull();
  });

  it("QUERY filters with nested groups, searches and sorts on the server", async () => {
    const filter: GridFilterGroup = {
      kind: "group",
      combinator: "or",
      children: [
        { kind: "condition", field: "done", operator: "eq", value: true },
        {
          kind: "group",
          combinator: "and",
          children: [{ kind: "condition", field: "createdAt", operator: "lt", value: 1_764_656_520_000 }],
        },
      ],
    };
    const page = await readPage(
      gridQuery({ filter, search: "THE", sorting: [{ field: "title", direction: "desc", nulls: "last" }] }),
    );
    const expected = all
      .filter((todo) => (todo.done || todo.createdAt < 1_764_656_520_000) && todo.title.toLowerCase().includes("the"))
      .map(({ title }) => title)
      .toSorted((left, right) => right.localeCompare(left, "en", { numeric: true, sensitivity: "base" }));

    expect(expected.length).toBeGreaterThan(1);
    expect(page.rows.map(({ title }) => title)).toEqual(expected);
    expect(page.total).toBe(expected.length);
  });

  it("QUERY reads every todo once from cursor to cursor, while others are added and removed", async () => {
    const sorting: GridQuery["sorting"] = [{ field: "updatedAt", direction: "desc", nulls: "last" }];
    const first = await readPage(gridQuery({ sorting, pagination: { kind: "cursor", cursor: null, pageSize: 7 } }));
    const seen = first.rows.map(({ id }) => id);
    const before = (await readPage(gridQuery({ sorting }))).rows.map(({ id }) => id);

    await send(`${server.origin}/todos/${first.rows.at(-1)?.id}`, "DELETE");
    for (let cursor = first.nextCursor; cursor !== null;) {
      const next = await readPage(gridQuery({ sorting, pagination: { kind: "cursor", cursor, pageSize: 7 } }));
      seen.push(...next.rows.map(({ id }) => id));
      cursor = next.nextCursor;
    }

    expect(seen).toEqual(before);
  });

  it("QUERY opens a numbered page", async () => {
    const page = await readPage(gridQuery({ pagination: { kind: "offset", pageIndex: 2, pageSize: 12 } }));

    expect(page.rows).toHaveLength(6);
    expect(page.total).toBe(30);
  });

  it("QUERY refuses a field outside the allow-list, by the field of the request", async () => {
    const reply = await ask(
      gridQuery({
        filter: { kind: "group", combinator: "and", children: [{ kind: "condition", field: "secret", operator: "isEmpty" }] },
      }),
    );

    expect(reply.status).toBe(400);
    expect(errorOf(reply)).toMatchObject({
      code: "VALIDATION_FAILED",
      fieldErrors: { "body.filter.children.0.field": ["No column secret can be filtered"] },
    });
  });

  it.each([
    [
      "a filter nested too deep",
      {
        filter: {
          kind: "group",
          combinator: "and",
          children: [
            {
              kind: "group",
              combinator: "and",
              children: [
                {
                  kind: "group",
                  combinator: "and",
                  children: [
                    {
                      kind: "group",
                      combinator: "and",
                      children: [
                        {
                          kind: "group",
                          combinator: "and",
                          children: [{ kind: "condition", field: "done", operator: "isEmpty" }],
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      },
    ],
    ["a page larger than the bound", { pagination: { kind: "offset", pageIndex: 0, pageSize: 1001 } }],
    ["a field that would reach a prototype", { sorting: [{ field: "__proto__", direction: "asc", nulls: "last" }] }],
  ])("QUERY refuses %s before it reads anything", async (_name, parts) => {
    const reply = await ask({ ...gridQuery(), ...parts });

    expect(reply.status).toBe(400);
    expect(errorOf(reply).code).toBe("VALIDATION_FAILED");
  });

  it("QUERY refuses grouping and a field it may not sort by", async () => {
    expect(errorOf(await ask(gridQuery({ grouping: ["done"] }))).fieldErrors).toEqual({
      "body.grouping": ["This grid groups the rows it shows itself"],
    });
    expect((await ask(gridQuery({ sorting: [{ field: "secret", direction: "asc", nulls: "last" }] }))).status).toBe(400);
  });
});

describe("the facets of the todos' grid (e2e)", () => {
  let server: TestApp;

  beforeAll(async () => {
    server = await startApp();
  });

  afterAll(async () => {
    await server.app.close();
  });

  /** Asks for facets. */
  const count = (request: object): ReturnType<typeof send> =>
    send(`${server.origin}/todos/grid/facets`, "QUERY", z.json().parse(JSON.parse(JSON.stringify(request))));

  it("QUERY counts done and open todos among those the search matches", async () => {
    const reply = await count({ match: { filter: null, search: "" }, fields: ["done", "locked"] });

    expect(parseOutput(todoGrid.facets, reply.json)).toEqual({
      facets: [
        {
          field: "done",
          values: [
            { value: false, count: 22 },
            { value: true, count: 8 },
          ],
          otherCount: 0,
        },
        { field: "locked", values: [{ value: false, count: 30 }], otherCount: 0 },
      ],
    });
  });

  it("QUERY refuses a column outside the allow-list", async () => {
    const reply = await count({ match: { filter: null, search: "" }, fields: ["secret"] });

    expect(errorOf(reply).fieldErrors).toEqual({ "body.fields": ["No column secret can be counted"] });
  });
});

describe("the export of the todos' grid (e2e)", () => {
  let server: TestApp;

  beforeEach(async () => {
    server = await startApp();
  });

  afterEach(async () => {
    await server.app.close();
  });

  const request = {
    sorting: [{ field: "createdAt", direction: "asc", nulls: "last" }],
    filter: {
      kind: "group",
      combinator: "and",
      children: [{ kind: "condition", field: "title", operator: "startsWith", value: "=" }],
    },
    search: "",
    columns: [
      { field: "title", header: "Title" },
      { field: "done", header: "Done" },
      { field: "createdAt", header: "Created, in KL" },
    ],
    timeZone: "Asia/Kuala_Lumpur",
  };

  /** Sends an export request and reads the answer as text. */
  const download = (body: object): Promise<Response> =>
    fetch(`${server.origin}/todos/grid/export`, {
      method: "QUERY",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });

  it("QUERY streams every matching todo as CSV, guarded against formulas, instants in the viewer's zone", async () => {
    const created = await send(`${server.origin}/todos`, "POST", { title: '=HYPERLINK("http://evil.test","Click")' });
    const { createdAt } = parseOutput(contract.todos.create, created.json);
    const response = await download(request);
    const kl = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kuala_Lumpur", dateStyle: "short", timeStyle: "medium" });

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(response.headers.get("content-disposition")).toBe('attachment; filename="todos.csv"');
    const bytes = Buffer.from(await response.arrayBuffer());

    // The byte order mark first, which a reader of the text drops.
    expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(bytes.subarray(3).toString("utf8")).toBe(
      `Title,Done,"Created, in KL"\r\n"'=HYPERLINK(""http://evil.test"",""Click"")",To do,${kl.format(createdAt).replace(" ", "T")}.${String(createdAt % 1000).padStart(3, "0")}+08:00\r\n`,
    );
  });

  it("QUERY exports every todo when nothing is filtered, one line each after the headings", async () => {
    const text = await (await download({ ...request, filter: null })).text();

    expect(text.split("\r\n")).toHaveLength(32);
  });

  it("QUERY refuses a column outside the allow-list with the JSON error envelope, before it writes anything", async () => {
    const response = await download({ ...request, columns: [{ field: "secret", header: "Secret" }] });

    expect(response.status).toBe(400);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(errorOf({ json: z.json().parse(await response.json()) }).fieldErrors).toEqual({
      "body.columns.0.field": ["No column secret can be exported"],
    });
  });

  it("QUERY refuses an unknown time zone", async () => {
    const response = await download({ ...request, timeZone: "Mars/Olympus_Mons" });

    expect(response.status).toBe(400);
  });
});

describe("the bulk changes of the todos' grid (e2e)", () => {
  let server: TestApp;
  let open: Todo[];
  const KEY = "1f0f3f4e-6c1d-4d3a-9a53-2f7f5f1f7a10";
  const openFilter: GridFilterGroup = {
    kind: "group",
    combinator: "and",
    children: [{ kind: "condition", field: "done", operator: "eq", value: false }],
  };

  beforeEach(async () => {
    server = await startApp();
    const page: GridPage<Todo> = parseOutput(
      todoGrid.page,
      (
        await send(
          `${server.origin}/todos/grid`,
          "QUERY",
          z.json().parse(JSON.parse(JSON.stringify(gridQuery({ filter: openFilter })))),
        )
      ).json,
    );
    open = [...page.rows];
  });

  afterEach(async () => {
    await server.app.close();
  });

  /** Sends a bulk change. */
  const change = (action: "update" | "remove", body: object, headers: Record<string, string> = {}): ReturnType<typeof send> =>
    send(`${server.origin}/todos/grid/${action}`, "POST", z.json().parse(JSON.parse(JSON.stringify(body))), headers);

  /** How many todos are open now. */
  const openCount = async (): Promise<number | null> =>
    parseOutput(
      todoGrid.page,
      (
        await send(
          `${server.origin}/todos/grid`,
          "QUERY",
          z.json().parse(JSON.parse(JSON.stringify(gridQuery({ filter: openFilter })))),
        )
      ).json,
    ).total;

  it("POST completes every open todo the person confirmed, with 200 and the outcome, not the rows", async () => {
    const selection = {
      kind: "all-matching",
      match: { filter: openFilter, search: "" },
      excluded: [open.at(0)?.id],
      expectedCount: 21,
    };
    const reply = await change("update", { selection, changes: { done: true } });

    expect(reply.status).toBe(200);
    expect(parseOutput(todoGrid.update, reply.json)).toEqual({ kind: "applied", affected: 21 });
    expect(await openCount()).toBe(1);
  });

  it("POST answers a conflict and changes nothing when the count the person confirmed is no longer right", async () => {
    await send(`${server.origin}/todos`, "POST", { title: "Added by someone else" });
    const selection = { kind: "all-matching", match: { filter: openFilter, search: "" }, excluded: [], expectedCount: 22 };
    const reply = await change("remove", { selection });

    expect(reply.status).toBe(200);
    expect(parseOutput(todoGrid.remove, reply.json)).toEqual({
      kind: "conflict",
      expectedCount: 22,
      actualCount: 23,
      issues: [],
    });
    expect(await openCount()).toBe(23);
  });

  it("POST with the same idempotency key removes the picked todos once and answers the first outcome again", async () => {
    const selection = { kind: "explicit", ids: open.slice(0, 3).map(({ id }) => id) };
    const first = await change("remove", { selection }, { "idempotency-key": KEY });
    const again = await change("remove", { selection }, { "idempotency-key": KEY });
    const withoutKey = await change("remove", { selection });

    expect(first.json).toEqual(again.json);
    expect(parseOutput(todoGrid.remove, first.json)).toEqual({ kind: "applied", affected: 3 });
    expect(parseOutput(todoGrid.remove, withoutKey.json)).toMatchObject({ kind: "conflict", expectedCount: 3, actualCount: 0 });
    expect(await openCount()).toBe(19);
  });

  it("POST refuses a selection that is not one, and a filter on a field outside the allow-list", async () => {
    expect((await change("update", { selection: { kind: "explicit", ids: [] }, changes: { done: true } })).status).toBe(400);
    expect((await change("update", { selection: { kind: "everything" }, changes: { done: true } })).status).toBe(400);
    const filter = { kind: "group", combinator: "and", children: [{ kind: "condition", field: "secret", operator: "isEmpty" }] };
    const reply = await change("remove", {
      selection: { kind: "all-matching", match: { filter, search: "" }, excluded: [], expectedCount: 1 },
    });

    expect(errorOf(reply).fieldErrors).toEqual({
      "body.selection.match.filter.children.0.field": ["No column secret can be filtered"],
    });
  });
});
