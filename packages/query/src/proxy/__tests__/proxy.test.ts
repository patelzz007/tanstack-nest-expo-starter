import { once } from "node:events";
import { createServer } from "node:net";
import { inspect } from "node:util";

import { contract, ErrorEnvelopeSchema } from "@repo/contracts";
import { ADMIN_KEY_HEADER, adminContract, adminHeaders } from "@repo/contracts/admin";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { z } from "zod";

import { hold } from "../../../test/fake-api.js";
import { uuid } from "../../../test/fixtures.js";
import { Upstream } from "../../../test/proxy/upstream.js";
import { forwardToApi, type ProxyOptions } from "../index.js";

/** What this server believes its own address is. Visitors use another one, as they do behind Caddy or nginx. */
const INTERNAL = "http://127.0.0.1:3000";
const PUBLIC = "https://todos.example.test";
const ID = uuid(1);

let upstream: Upstream;

beforeEach(async () => {
  upstream = await Upstream.start();
});

afterEach(async () => {
  vi.restoreAllMocks();
  await upstream.stop();
});

/** The proxy's configuration in every test. */
function options(changes: Partial<ProxyOptions> = {}): ProxyOptions {
  return { basePath: "/api", apiUrl: `${upstream.url}/`, publicOrigin: PUBLIC, ...changes };
}

/** Sends a request through the proxy, as the application's server receives it. */
function send(path: string, init: RequestInit = {}, changes: Partial<ProxyOptions> = {}): Promise<Response> {
  return forwardToApi(new Request(INTERNAL + path, init), options(changes));
}

/** The code of the error envelope a response carries. */
async function codeOf(response: Response): Promise<string> {
  return ErrorEnvelopeSchema.parse(await response.json()).error.code;
}

describe("forwarding", () => {
  it.each([
    { method: "GET", path: "/todos?limit=2&cursor=a%26b", body: undefined },
    { method: "GET", path: "/health", body: undefined },
    { method: "QUERY", path: "/todos/search?limit=2", body: '{"text":"milk"}' },
    { method: "POST", path: "/todos", body: '{"title":"Buy milk"}' },
    { method: "PUT", path: `/todos/${ID}`, body: '{"title":"Buy milk","done":true}' },
    { method: "PATCH", path: `/todos/${ID}`, body: '{"done":true}' },
    { method: "DELETE", path: `/todos/${ID}`, body: undefined },
    { method: "POST", path: "/batch", body: '{"calls":[]}' },
  ])("keeps the method, path and body of $method $path", async ({ method, path, body }) => {
    const response = await send(`/api${path}`, {
      method,
      ...(body === undefined ? {} : { body, headers: { "content-type": "application/json" } }),
    });

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({ success: true, data: { id: 1 }, meta: {} });
    expect(upstream.requests).toMatchObject([{ method, url: path, body: body ?? "" }]);
  });

  it("passes on only the headers that are on the lists", async () => {
    const response = await send("/api/todos", {
      method: "POST",
      body: "{}",
      headers: {
        "content-type": "application/json",
        "content-length": "2",
        "idempotency-key": ID,
        authorization: "Bearer from-the-page",
        cookie: "session=secret",
        "x-forwarded-for": "10.0.0.1",
      },
    });

    const received = upstream.requests.at(0)?.headers;
    expect(received).toMatchObject({ "content-type": "application/json", "content-length": "2", "idempotency-key": ID });
    expect(Object.keys(received ?? {})).not.toEqual(
      expect.arrayContaining([expect.stringMatching(/^(authorization|cookie|x-forwarded-for)$/)]),
    );
    expect(Object.fromEntries(response.headers)).toEqual({ "cache-control": "no-store", "content-type": "application/json" });
  });

  it("adds the headers that say who the visitor is", async () => {
    const authenticate = async ({ headers }: Request): Promise<Record<string, string>> => ({
      authorization: `Bearer for-${headers.get("cookie")}`,
    });
    await send("/api/todos", { headers: { cookie: "session=1" } }, { authenticate });

    expect(upstream.requests.at(0)?.headers.authorization).toBe("Bearer for-session=1");
  });
});

describe("what is not in the contract", () => {
  it.each([
    ["GET", "/api/docs-json"],
    ["GET", "/api/"],
    ["GET", "/other"],
    ["GET", "/apis/todos"],
    ["GET", "/api/batch"],
    ["POST", "/api/health"],
    ["OPTIONS", "/api/todos"],
    ["HEAD", "/api/todos"],
    ["GET", "/api//evil.test/todos"],
    ["GET", "/api/todos/../docs-json"],
    ["GET", "/api/todos/%2e%2e/docs-json"],
    ["GET", "/api/todos/%"],
    // Express would open the live stream for these, although the contract reads them as the ID of a todo.
    ["GET", "/api/todos/Changes"],
    ["GET", "/api/todos/%63hanges"],
    ["GET", "/api/todos/%43HANGES"],
    ["GET", "/api/todos/changes/"],
  ])("refuses %s %s without asking the API", async (method, path) => {
    const response = await send(path, { method });

    expect(response.status).toBe(404);
    if (method !== "HEAD") expect(await codeOf(response)).toBe("NOT_FOUND");
    expect(upstream.requests).toEqual([]);
  });

  it("keeps an encoded slash encoded", async () => {
    await send("/api/todos/a%2F..%2Fdocs-json");
    expect(upstream.requests).toMatchObject([{ url: "/todos/a%2F..%2Fdocs-json" }]);
  });
});

describe("the admin endpoints", () => {
  const KEY = "the-key-of-the-server-of-the-admin-app";
  const admin: Partial<ProxyOptions> = {
    contracts: [contract, adminContract],
    authenticate: () => adminHeaders(KEY),
  };
  const requests: readonly [method: string, path: string][] = [
    ["GET", "/admin/overview"],
    ["GET", "/admin/activity?limit=5&cursor=abc"],
    ["GET", "/admin/trash"],
    ["PUT", `/admin/trash/${ID}/restore`],
    ["DELETE", `/admin/trash/${ID}`],
    ["PUT", `/admin/todos/${ID}/lock`],
    ["DELETE", `/admin/todos/${ID}/lock`],
    ["PUT", "/admin/reset"],
  ];

  it.each(requests)("are not forwarded unless the app asks for them: %s %s", async (method, path) => {
    expect((await send(`/api${path}`, { method })).status).toBe(404);
    expect(upstream.requests).toEqual([]);

    expect((await send(`/api${path}`, { method }, admin)).status).toBe(201);
    expect(upstream.requests).toMatchObject([{ method, url: path, headers: { [ADMIN_KEY_HEADER]: KEY } }]);
  });

  it.each([
    ["GET", "/api/Admin/overview"],
    ["GET", "/api/ADMIN/OVERVIEW"],
    ["GET", "/api/%61dmin/overview"],
    ["GET", "/api//admin/overview"],
    ["GET", "/api/admin/overview/"],
    ["GET", "/api/admin%2Foverview"],
    ["GET", "/api/todos/../admin/overview"],
    ["GET", "/api/todos/%2e%2e/admin/overview"],
    ["GET", "/api/todos/%2E%2E%2Fadmin/overview"],
    ["GET", "/api/todos/..\\admin\\overview"],
    ["GET", "/api/todos;/../admin/overview"],
    ["PUT", "/api/todos/../admin/reset"],
    ["DELETE", `/api/todos/${ID}/../../admin/trash/${ID}`],
  ])("cannot be reached around the public contract: %s %s", async (method, path) => {
    expect((await send(path, { method })).status).toBe(404);
    expect(upstream.requests).toEqual([]);
  });

  it.each(["/api/todos/..%2Fadmin%2Foverview", "/api/todos/%2e%2e%2fadmin%2foverview", "/api/todos/..%5Cadmin%5Coverview"])(
    "stay out of reach of the ID %s, which reaches the API as one encoded part",
    async (path) => {
      await send(path);

      const [received] = upstream.requests;
      expect(received?.url).toMatch(/^\/todos\/\.\.%(?:2F|5C)admin%(?:2F|5C)overview$/);
    },
  );

  it.each([
    ["PUT", "/api/admin/todos/%2e%2e/lock"],
    ["DELETE", "/api/admin/trash/%2e%2e"],
    ["PUT", "/api/admin/../todos"],
    ["GET", "/api/Admin/trash"],
    ["POST", "/api/admin/reset"],
    ["GET", "/api/admin/docs-json"],
  ])("are the only ones the admin app adds: %s %s is refused", async (method, path) => {
    expect((await send(path, { method }, admin)).status).toBe(404);
    expect(upstream.requests).toEqual([]);
  });

  it("never pass on a key that a browser sent", async () => {
    const headers = { [ADMIN_KEY_HEADER]: "guessed", "X-ADMIN-API-KEY": "guessed", connection: ADMIN_KEY_HEADER };

    await send("/api/todos", { headers });
    await send("/api/admin/overview", { headers }, { contracts: [contract, adminContract] });
    await send("/api/admin/overview", { headers }, admin);

    expect(upstream.requests.map(({ headers: received }) => received[ADMIN_KEY_HEADER])).toEqual([undefined, undefined, KEY]);
  });

  it("refuse a change from another site before the key is added", async () => {
    const response = await send("/api/admin/reset", { method: "PUT", headers: { "sec-fetch-site": "cross-site" } }, admin);

    expect(response.status).toBe(403);
    expect(upstream.requests).toEqual([]);
  });
});

describe("changes from other sites", () => {
  /** Adds a todo with the headers a browser would send. */
  const change = (headers: Record<string, string>): Promise<Response> =>
    send("/api/todos", { method: "POST", body: "{}", headers: { "content-type": "application/json", ...headers } });

  it.each([
    ["the browser says it is our own page, whatever the server is called", { "sec-fetch-site": "same-origin", origin: PUBLIC }],
    ["the user made the request by hand", { "sec-fetch-site": "none" }],
    ["the origin is the public address, and the reverse proxy replaced the host", { origin: PUBLIC, host: "127.0.0.1:3000" }],
    ["the origin is the host that was asked for", { origin: "http://192.168.1.5:3000", host: "192.168.1.5:3000" }],
    ["it does not come from a browser", {}],
  ])("lets a change through when %s", async (_reason, headers: Record<string, string>) => {
    expect((await change(headers)).status).toBe(201);
  });

  it.each([
    ["the browser says it is another site", { "sec-fetch-site": "cross-site", origin: PUBLIC }],
    ["it comes from another subdomain", { "sec-fetch-site": "same-site", origin: "https://blog.example.test" }],
    ["the origin is another site", { origin: "https://evil.test", host: "todos.example.test" }],
    // The address this server sees itself under is not one a visitor's browser would name.
    ["the origin only matches the internal address", { origin: INTERNAL, host: "todos.example.test" }],
    ["the origin is hidden", { origin: "null", host: "todos.example.test" }],
  ])("refuses a change when %s", async (_reason, headers) => {
    const response = await change(headers);

    expect(response.status).toBe(403);
    expect(await codeOf(response)).toBe("FORBIDDEN");
    expect(upstream.requests).toEqual([]);
  });

  it("checks a batch and every method that changes something, and leaves reads alone", async () => {
    const headers = { "sec-fetch-site": "cross-site" };
    const statuses = await Promise.all(
      [
        ["POST", "/api/batch"],
        ["PUT", `/api/todos/${ID}`],
        ["PATCH", `/api/todos/${ID}`],
        ["DELETE", `/api/todos/${ID}`],
        ["GET", "/api/todos"],
        ["QUERY", "/api/todos/search"],
      ].map(async ([method = "", path = ""]) => (await send(path, { method, headers })).status),
    );

    expect(statuses).toEqual([403, 403, 403, 403, 201, 201]);
  });
});

describe("streams", () => {
  it("passes on each part of an answer as it arrives, and ends the API's work when the browser leaves", async () => {
    const left = hold<undefined>();
    upstream.takeOver = (response): void => {
      response.writeHead(200, {
        "content-type": "text/event-stream",
        "cache-control": "no-cache, no-transform",
        "x-accel-buffering": "no",
      });
      response.write("data: first\n\n");
      response.on("close", (): void => left.resolve(undefined));
    };
    const browser = new AbortController();

    const response = await send("/api/todos/changes", { signal: browser.signal });
    const chunk = await response.body?.getReader().read();

    expect(new TextDecoder().decode(z.instanceof(Uint8Array).parse(chunk?.value))).toBe("data: first\n\n");
    expect(Object.fromEntries(response.headers)).toEqual({
      "content-type": "text/event-stream",
      "cache-control": "no-cache, no-transform",
      "x-accel-buffering": "no",
    });
    browser.abort();
    await left.promise;
  });

  it("sends a body on while it is still arriving", async () => {
    const received = hold<string>();
    upstream.takeOver = (response, request): void => {
      request.once("data", (chunk: Buffer): void => received.resolve(chunk.toString()));
      request.on("end", (): void => void response.writeHead(204).end());
    };
    const upload = new TransformStream<Uint8Array, Uint8Array>();
    const writer = upload.writable.getWriter();
    const init: RequestInit & { duplex: "half" } = { method: "POST", body: upload.readable, duplex: "half" };

    const response = send("/api/todos", init);
    await writer.write(new TextEncoder().encode("first part"));
    await expect(received.promise).resolves.toBe("first part");
    await writer.close();

    expect((await response).status).toBe(204);
  });
});

describe("an API that does not answer", () => {
  it("says so in the contract's words, and logs the reason under the same ID", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const gone = createServer();
    gone.listen(0, "127.0.0.1");
    await once(gone, "listening");
    const { port } = z.object({ port: z.number() }).parse(gone.address());
    gone.close();
    await once(gone, "close");

    const response = await send("/api/health", {}, { apiUrl: `http://127.0.0.1:${port}` });

    expect(response.status).toBe(503);
    const { error } = ErrorEnvelopeSchema.parse(await response.json());
    expect(error).toMatchObject({ code: "SERVICE_UNAVAILABLE", message: "The service is not available. Try again later" });
    expect(log).toHaveBeenCalledExactlyOnceWith(
      "The API could not be reached",
      expect.objectContaining({ requestId: error.requestId, method: "GET", path: "/health" }),
    );
  });

  it.each([
    {
      name: "a malformed admin key",
      authenticate: () => adminHeaders(`${"k".repeat(32)}\nsecret`),
      reason: "ADMIN_API_KEY must be",
    },
    { name: "any other header", authenticate: () => ({ authorization: "Bearer\nsecret" }), reason: '"authorization"' },
  ])("logs that $name cannot be sent, and never its value", async ({ authenticate, reason }) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);

    expect((await send("/api/health", {}, { authenticate })).status).toBe(503);

    expect(upstream.requests).toEqual([]);
    const logged = inspect(log.mock.calls);
    expect(logged).toContain(reason);
    expect(logged).not.toContain("secret");
  });

  it("does not follow a redirect to somewhere else", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    upstream.takeOver = (response): void => void response.writeHead(302, { location: "http://evil.test/" }).end();

    expect((await send("/api/health")).status).toBe(503);
  });

  it("does not log a visitor who left before the answer", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const browser = new AbortController();
    upstream.takeOver = (): void => browser.abort();

    expect((await send("/api/health", { signal: browser.signal })).status).toBe(503);
    expect(log).not.toHaveBeenCalled();
  });
});
