// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { z } from "zod";

import { todo } from "../../../../../../packages/query/test/fixtures";
import { StubApi } from "../../../../../../packages/query/test/stub-api";
import { SITE } from "../../../lib/site";
import { Route } from "../../../routes/api/$";

type Handler = (context: { request: Request }) => Promise<Response>;

let stub: StubApi;

beforeEach(async () => {
  stub = await StubApi.start([todo(1, { title: "Buy milk" }), todo(2, { title: "Call Ann" })]);
  vi.stubEnv("API_URL", stub.url);
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await stub.stop();
});

/** Sends a request to the route, which takes every method. */
async function send(path: string, init: RequestInit): Promise<Response> {
  const { ANY } = z.object({ ANY: z.custom<Handler>() }).parse(Route.options.server?.handlers);
  return ANY({ request: new Request(new URL(path, "http://127.0.0.1:9000"), init) });
}

describe("/api", () => {
  it("forwards a QUERY with its body", async () => {
    const response = await send("/api/todos/search", {
      method: "QUERY",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: "ann" }),
    });

    expect(await response.json()).toMatchObject({ success: true, data: [{ title: "Call Ann" }] });
  });

  it("accepts a change from the public address of this app, and from no other", async () => {
    const change = (origin: string): RequestInit => ({ method: "DELETE", headers: { origin } });
    const path = `/api/todos/${todo(1).id}`;

    expect((await send(path, change("https://evil.test"))).status).toBe(403);
    expect((await send(path, change(new URL(SITE.url).origin))).status).toBe(200);
    expect(stub.api.stored.map(({ title }) => title)).toEqual(["Call Ann"]);
  });

  it("forwards the grids' endpoints, which the public contract does not name", async () => {
    const query = {
      sorting: [],
      filter: null,
      search: "",
      pagination: { kind: "offset", pageIndex: 0, pageSize: 20 },
      grouping: [],
    };
    await send("/api/todos/grid", {
      method: "QUERY",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(query),
    });

    expect(stub.api.log).toContain("QUERY /todos/grid");
  });
});
