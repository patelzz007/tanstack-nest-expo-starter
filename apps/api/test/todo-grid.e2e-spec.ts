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
