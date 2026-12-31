import { batchEndpoint, contract, type HttpMethod, listEndpoints, parseOutput, type TodoChange } from "@repo/contracts";
import { ADMIN_KEY_HEADER, adminContract, adminHeaders } from "@repo/contracts/admin";

import { errorOf, type Reply, send, type TestApp } from "./support/test-app.js";

const { admin } = adminContract;
const { todos } = contract;
const KEY = "an-admin-key-of-at-least-32-characters";
const ID = "0b0f3f4e-6c1d-4d3a-9a53-2f7f5f1f7a10";

/** Every admin endpoint, with an ID in its path. */
const ROUTES = listEndpoints(adminContract).map(({ method, path }) => ({ method, path: path.replace(":id", ID) }));

describe("the admin endpoints (e2e)", () => {
  let server: TestApp;

  /** Starts the API with this environment. It is imported anew, because it reads the environment when it is. */
  const start = async (env: Record<string, string>): Promise<void> => {
    for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
    vi.resetModules();
    const { startApp } = await import("./support/test-app.js");
    server = await startApp();
  };

  afterEach(async () => {
    vi.unstubAllEnvs();
    await server.app.close();
  });

  /** Sends a request to a path. */
  const call = (method: HttpMethod, path: string, headers: Record<string, string> = {}): Promise<Reply> =>
    send(server.origin + path, method, undefined, headers);

  describe("with a key", () => {
    beforeEach(() => start({ NODE_ENV: "production", ADMIN_API_KEY: KEY }));

    it.each(ROUTES)("refuses $method $path without it, or with another", async ({ method, path }) => {
      for (const headers of [{}, adminHeaders(`${KEY}x`), adminHeaders(KEY.toUpperCase()), { authorization: `Bearer ${KEY}` }]) {
        const reply = await call(method, path, headers);
        expect(reply.status).toBe(401);
        expect(errorOf(reply).code).toBe("UNAUTHENTICATED");
      }
      // In whatever way Express lets the path be written.
      expect((await call(method, path.toUpperCase())).status).toBe(401);
      expect((await call(method, `${path}/`)).status).toBe(401);
      expect((await call(method, path.replace("/admin", "/%61dmin"))).status).toBe(404);

      expect([200, 404]).toContain((await call(method, path, adminHeaders(KEY))).status);
    });

    it("is not opened by a key in the URL, and does not quote the key", async () => {
      const reply = await call("GET", `/admin/overview?${ADMIN_KEY_HEADER}=${KEY}`);
      expect(reply.status).toBe(401);
      expect(JSON.stringify(reply.json)).not.toContain(KEY);
    });

    it("cannot be reached from a batch, even with the key", async () => {
      const calls = ROUTES.map(({ method, path }) => ({ method, path }));
      const reply = await send(`${server.origin}/batch`, "POST", { calls }, adminHeaders(KEY));

      expect(parseOutput(batchEndpoint, reply.json).map(({ status }) => status)).toEqual(ROUTES.map(() => 404));
    });

    it("leaves the public endpoints open", async () => {
      expect((await call("GET", "/todos")).status).toBe(200);
    });

    it("does not let a page of another site ask with the key", async () => {
      const response = await fetch(`${server.origin}/admin/reset`, {
        method: "OPTIONS",
        headers: {
          origin: "http://localhost:3000",
          "access-control-request-method": "PUT",
          "access-control-request-headers": ADMIN_KEY_HEADER,
        },
      });
      expect(response.headers.get("access-control-allow-headers")).not.toContain(ADMIN_KEY_HEADER);
    });
  });

  it("is closed in production when no key is configured, whatever is sent", async () => {
    await start({ NODE_ENV: "production", ADMIN_API_KEY: "" });

    for (const { method, path } of ROUTES) {
      for (const headers of [{}, { [ADMIN_KEY_HEADER]: "" }, adminHeaders(KEY)]) {
        const reply = await call(method, path, headers);
        expect(reply.status).toBe(403);
        expect(errorOf(reply).code).toBe("FORBIDDEN");
      }
    }
  });

  it("asks for a key in development too, when one is configured", async () => {
    await start({ NODE_ENV: "development", ADMIN_API_KEY: KEY });
    expect((await call("GET", "/admin/overview")).status).toBe(401);
  });

  describe("in development", () => {
    beforeEach(() => start({ NODE_ENV: "development", ADMIN_API_KEY: "" }));

    it("shows a lock to everyone and holds them to it", async () => {
      await send(`${server.origin}/todos`, "POST", { id: ID, title: "Mine" });
      expect(parseOutput(admin.lock, (await call("PUT", `/admin/todos/${ID}/lock`)).json).locked).toBe(true);

      expect(parseOutput(todos.byId, (await call("GET", `/todos/${ID}`)).json).locked).toBe(true);
      const replies = await Promise.all([
        send(`${server.origin}/todos/${ID}`, "PUT", { title: "x", done: true }),
        send(`${server.origin}/todos/${ID}`, "PATCH", { done: true }),
        call("DELETE", `/todos/${ID}`),
      ]);
      expect(replies.map((reply) => [reply.status, errorOf(reply).code])).toEqual(replies.map(() => [409, "CONFLICT"]));

      // Nobody can take it off by sending the field.
      expect((await send(`${server.origin}/todos/${ID}`, "PATCH", { locked: false })).status).toBe(400);
      await call("DELETE", `/admin/todos/${ID}/lock`);
      expect((await send(`${server.origin}/todos/${ID}`, "PATCH", { done: true })).status).toBe(200);
    });

    it("moves a deleted todo to the trash, from where it can come back or go for good", async () => {
      await send(`${server.origin}/todos`, "POST", { id: ID, title: "Mine" });
      await call("DELETE", `/todos/${ID}`);

      const trash = parseOutput(admin.trash, (await call("GET", "/admin/trash?limit=1")).json);
      expect(trash.data).toMatchObject([{ id: ID, title: "Mine" }]);
      expect(parseOutput(admin.restore, (await call("PUT", `/admin/trash/${ID}/restore`)).json).title).toBe("Mine");
      expect((await call("GET", `/todos/${ID}`)).status).toBe(200);

      await call("DELETE", `/todos/${ID}`);
      expect(parseOutput(admin.purge, (await call("DELETE", `/admin/trash/${ID}`)).json)).toEqual({ id: ID });
      expect((await call("PUT", `/admin/trash/${ID}/restore`)).status).toBe(404);
    });

    it("sums up the todos, and pages through what happened", async () => {
      await send(`${server.origin}/todos`, "POST", { id: ID, title: "Mine", done: true });
      await call("DELETE", `/todos/${ID}`);

      const overview = parseOutput(admin.overview, (await call("GET", "/admin/overview")).json);
      expect(overview).toMatchObject({ total: 30, trashed: 1 });
      expect(overview.addedPerDay.reduce((sum, { count }) => sum + count, 0)).toBe(30);

      const first = parseOutput(admin.activity, (await call("GET", "/admin/activity?limit=1")).json);
      const next = await call("GET", `/admin/activity?limit=1&cursor=${first.meta.nextCursor}`);
      expect([...first.data, ...parseOutput(admin.activity, next.json).data].map(({ action }) => action)).toEqual([
        "deleted",
        "created",
      ]);
    });

    it.each(["/admin/activity", "/admin/trash"])("%s refuses a cursor of another list, and one too many", async (path) => {
      const { meta } = parseOutput(todos.list, (await call("GET", "/todos?limit=1")).json);

      expect((await call("GET", `${path}?cursor=${meta.nextCursor}`)).status).toBe(400);
      expect((await call("GET", `${path}?limit=101`)).status).toBe(400);
    });

    it("reports admin changes on the live stream of everyone, up to a reset of a full list", async () => {
      for (let count = 0; count < 970; count += 1) await send(`${server.origin}/todos`, "POST", { title: "x".repeat(200) });
      const stream = await fetch(`${server.origin}/todos/changes`);
      const [first] = parseOutput(todos.list, (await call("GET", "/todos?limit=1&page=1&sort=createdAt&order=asc")).json).data;

      await call("PUT", `/admin/todos/${first?.id}/lock`);
      expect(parseOutput(admin.reset, (await call("PUT", "/admin/reset")).json)).toEqual({ total: 30 });

      const changes: TodoChange[] = [];
      let text = "";
      for await (const chunk of stream.body?.pipeThrough(new TextDecoderStream()) ?? []) {
        text += chunk;
        const messages = text.split("\n\n");
        text = messages.pop() ?? "";
        for (const message of messages) {
          const data = /^data: (?<json>.*)$/m.exec(message)?.groups?.json;
          if (data) changes.push(parseOutput(todos.changes, JSON.parse(data)));
        }
        if (changes.length >= 972) break;
      }

      expect(changes.at(0)).toMatchObject({ type: "todo.updated.v1", todo: { id: first?.id, locked: true } });
      expect(changes.slice(1, 971).every(({ type }) => type === "todo.removed.v1")).toBe(true);
      expect(changes.at(971)).toEqual({ type: "todo.updated.v1", todo: first });
    });
  });
});
