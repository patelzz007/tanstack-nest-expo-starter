// @vitest-environment node
import { ADMIN_KEY_HEADER } from "@repo/contracts/admin";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { z } from "zod";

import { todo } from "../../../../../../packages/query/test/fixtures";
import { StubApi } from "../../../../../../packages/query/test/stub-api";
import { FakeAdminApi } from "../../../../test/todos/fake-admin-api";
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
  vi.restoreAllMocks();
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

  it("sends the admin key of the server, and never one from the browser", async () => {
    FakeAdminApi.addTo(stub.api);
    vi.stubEnv("ADMIN_API_KEY", "k".repeat(32));
    const sent = vi.spyOn(globalThis, "fetch");
    const init: RequestInit = { headers: { [ADMIN_KEY_HEADER]: "guessed" } };

    expect(await (await send("/api/admin/overview", init)).json()).toMatchObject({ success: true, data: { total: 2 } });

    const keys = sent.mock.calls.map(([url, options]) => new Request(url, options).headers.get(ADMIN_KEY_HEADER));
    expect(keys).toEqual(["k".repeat(32)]);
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
