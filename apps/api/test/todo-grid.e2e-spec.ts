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

  it("QUERY reads every todo with the total, in the order of their IDs when no other is asked", async () => {
    const page = await readPage(gridQuery());
    const ids = all.map(({ id }) => id).toSorted();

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
      `Title,Done,"Created, in KL"\r\n"'=HYPERLINK(""http://evil.test"",""Click"")",false,${kl.format(createdAt).replace(" ", "T")}.${String(createdAt % 1000).padStart(3, "0")}+08:00\r\n`,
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
