import { compareTodosBy, contract, type JsonValue, type Page, parseOutput, type Todo } from "@repo/contracts";

import { errorOf, send, startApp, type TestApp } from "./support/test-app.js";

const { todos } = contract;
const ID = "0b0f3f4e-6c1d-4d3a-9a53-2f7f5f1f7a10";
const MISSING_ID = "0b0f3f4e-6c1d-4d3a-9a53-2f7f5f1f7a11";

describe("todos (e2e)", () => {
  let server: TestApp;
  let url: string;

  beforeEach(async () => {
    server = await startApp();
    url = `${server.origin}/todos`;
  });

  afterEach(async () => {
    await server.app.close();
  });

  /** Reads one page of the list. */
  const readPage = async (query: string): Promise<Page<Todo>> =>
    parseOutput(todos.list, (await send(`${url}?${query}`, "GET")).json);

  /** Adds a todo and returns it. */
  const add = async (title: string, id?: string): Promise<Todo> =>
    parseOutput(todos.create, (await send(url, "POST", { title, ...(id === undefined ? {} : { id }) })).json);

  it("GET lists the seeded todos, newest first", async () => {
    const { data, meta } = await readPage("");
    const times = data.map(({ createdAt }) => createdAt);

    expect(data).toHaveLength(20);
    expect(meta.limit).toBe(20);
    expect(times).toEqual(times.toSorted((left, right) => right - left));
  });

  it("GET reads every todo once while others are added and removed", async () => {
    const before = await readPage("limit=100");
    const first = await readPage("limit=7");
    const lastRead = first.data.at(-1);
    const seen = first.data.map(({ id }) => id);

    // The todo that the cursor points at goes too, so the position has to work without it.
    await send(`${url}/${lastRead?.id}`, "DELETE");
    await add("Added while reading");

    for (let cursor = first.meta.nextCursor; cursor !== null;) {
      const next = await readPage(`limit=7&cursor=${cursor}`);
      seen.push(...next.data.map(({ id }) => id));
      cursor = next.meta.nextCursor;
    }

    expect(seen).toEqual(before.data.map(({ id }) => id));
  });

  it("GET ends with an empty page when nothing comes after the cursor", async () => {
    const { meta } = await readPage("limit=29");
    const [last] = (await readPage(`limit=1&cursor=${meta.nextCursor}`)).data;
    await send(`${url}/${last?.id}`, "DELETE");

    expect(await readPage(`cursor=${meta.nextCursor}`)).toEqual({ data: [], meta: { nextCursor: null, limit: 20 } });
  });

  it.each(["nonsense", Buffer.from("{}").toString("base64url"), Buffer.from("null").toString("base64url")])(
    "GET refuses the cursor %s",
    async (cursor) => {
      const reply = await send(`${url}?cursor=${cursor}`, "GET");

      expect(reply.status).toBe(400);
      expect(Object.keys(errorOf(reply).fieldErrors)).toEqual(["query.cursor"]);
    },
  );

  it.each(["limit=0", "limit=101", "limit=1&limit=2", "page=0", "sort=title", "page=1&sort=id"])(
    "GET refuses the query %s",
    async (query) => {
      expect((await send(`${url}?${query}`, "GET")).status).toBe(400);
    },
  );

  it("GET opens any page in the order that was asked for, over all todos", async () => {
    const { data } = await readPage("limit=100");
    const byTitle = data.toSorted(compareTodosBy("title", "asc"));

    expect(await readPage("page=2&limit=7&sort=title&order=asc")).toEqual({
      data: byTitle.slice(7, 14),
      meta: { nextCursor: null, limit: 7, total: data.length },
    });
    // Without an order, numbered pages show the todos as the cursors do.
    expect((await readPage("page=1&limit=100")).data).toEqual(data);
  });

  it("GET gives the last page for a number past the end", async () => {
    const { data } = await readPage("limit=100");
    const rest = data.length % 7 || 7;

    expect((await readPage("page=99&limit=7")).data).toEqual(data.slice(-rest));
  });

  it("GET refuses a page number together with a cursor", async () => {
    const { meta } = await readPage("limit=1");
    const reply = await send(`${url}?page=1&cursor=${meta.nextCursor}`, "GET");

    expect(reply.status).toBe(400);
    expect(errorOf(reply).fieldErrors).toEqual({ "query.cursor": ["Use either a cursor or a page number"] });
  });

  it("QUERY searches with filters in the body and the page in the URL", async () => {
    const search = async (body: { text?: string; done?: boolean }, query = ""): Promise<Page<Todo>> =>
      parseOutput(todos.search, (await send(`${url}/search${query}`, "QUERY", body)).json);

    expect((await search({ text: "MILK" })).data.map(({ title }) => title)).toEqual(["Buy oat milk", "Buy milk"]);
    expect((await search({ done: true })).data.every(({ done }) => done)).toBe(true);
    expect((await search({ text: "milk", done: true })).data).toEqual([]);
    expect((await search({}, "?limit=3")).data).toHaveLength(3);
    expect(await search({ text: "milk" }, "?page=2&limit=1&sort=title&order=desc")).toMatchObject({
      data: [{ title: "Buy milk" }],
      meta: { total: 2 },
    });
    expect((await search({ text: "nothing like this" }, "?page=1")).meta.total).toBe(0);
  });

  it("POST adds a todo under a new ID, or under the one the client chose", async () => {
    const reply = await send(url, "POST", { title: "  Mine  ", id: ID });
    const mine = parseOutput(todos.create, reply.json);
    const other = await add("Another");

    expect(reply.status).toBe(201);
    expect(mine).toMatchObject({ id: ID, title: "Mine", done: false });
    expect(mine.updatedAt).toBe(mine.createdAt);
    expect(other.id).not.toBe(ID);
    expect(parseOutput(todos.byId, (await send(`${url}/${ID}`, "GET")).json)).toEqual(mine);
  });

  it("POST does not overwrite a todo that has the ID", async () => {
    await add("First", ID);
    const reply = await send(url, "POST", { title: "Second", id: ID });

    expect(reply.status).toBe(409);
    expect(errorOf(reply).code).toBe("CONFLICT");
    expect(parseOutput(todos.byId, (await send(`${url}/${ID}`, "GET")).json).title).toBe("First");
  });

  it("knows an ID again however it is written, so that one ID cannot name two todos", async () => {
    const id = ID.toUpperCase();
    await send(url, "POST", { id, title: "Mine" });

    expect((await send(url, "POST", { id: ID, title: "Copy" })).status).toBe(409);
    expect(parseOutput(todos.byId, (await send(`${url}/${id}`, "GET")).json)).toMatchObject({ id: ID, title: "Mine" });
  });

  it("PUT replaces the content and PATCH changes only what was sent", async () => {
    const created = await add("Before", ID);
    const replaced = parseOutput(todos.replace, (await send(`${url}/${ID}`, "PUT", { title: "Put", done: true })).json);
    const renamed = parseOutput(todos.update, (await send(`${url}/${ID}`, "PATCH", { title: "Patched" })).json);
    const reopened = parseOutput(todos.update, (await send(`${url}/${ID}`, "PATCH", { done: false })).json);

    expect(replaced).toMatchObject({ title: "Put", done: true, createdAt: created.createdAt });
    expect(renamed).toMatchObject({ title: "Patched", done: true });
    expect(reopened).toMatchObject({ title: "Patched", done: false });
    expect((await send(`${url}/${ID}`, "PUT", { title: "No done" })).status).toBe(400);
    expect((await send(`${url}/${ID}`, "PATCH", {})).status).toBe(400);
  });

  it("DELETE removes a todo and returns its ID", async () => {
    await add("Short-lived", ID);

    expect(parseOutput(todos.remove, (await send(`${url}/${ID}`, "DELETE")).json)).toEqual({ id: ID });
    expect((await send(`${url}/${ID}`, "GET")).status).toBe(404);
  });

  it.each<{ method: string; body?: JsonValue }>([
    { method: "GET" },
    { method: "PUT", body: { title: "x", done: true } },
    { method: "PATCH", body: { title: "x" } },
    { method: "DELETE" },
  ])("$method reports a todo that does not exist", async ({ method, body }) => {
    const reply = await send(`${url}/${MISSING_ID}`, method, body);

    expect(reply.status).toBe(404);
    expect(errorOf(reply).code).toBe("NOT_FOUND");
  });
});
