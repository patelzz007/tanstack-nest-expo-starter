import { defineDownload, type GridExportRequest } from "@repo/contracts";
import { describe, expect, it } from "vite-plus/test";

import { clientConfig, FakeApi, failure, type Handler, hold } from "../../../test/fake-api.js";
import { createApiClient } from "../../api-client.js";
import type { FetchFunction } from "../../ports.js";
import { RequestError } from "../../request-error.js";
import { Connection } from "../../transport/connection.js";

const request: GridExportRequest = {
  sorting: [],
  filter: null,
  search: "",
  columns: [{ field: "title", header: "Title" }],
  timeZone: "UTC",
};

/** A client on a fake API, or on a `fetch` of the test's own. */
function setUp(handler: Handler, fetch?: FetchFunction) {
  const server = new FakeApi(handler);
  const config = clientConfig(server);
  return { server, client: createApiClient(fetch === undefined ? config : { ...config, fetch }) };
}

/** The error a call failed with. */
async function failureOf(call: Promise<object>): Promise<RequestError> {
  try {
    await call;
  } catch (error) {
    if (error instanceof RequestError) return error;
  }
  throw new Error("The call did not fail with a RequestError");
}

describe("downloadCalls", () => {
  it("asks for the file with the query in the body, and gives its text with its name and type", async () => {
    const { server, client } = setUp(() => new Response("Title\r\nMilk\r\n", { headers: { "content-type": "text/csv" } }));
    const file = await client.api.todoGrid.export.call({ body: request });
    expect(file).toEqual({ text: "Title\r\nMilk\r\n", mediaType: "text/csv", fileName: "todos.csv" });
    expect(server.requests.at(0)).toMatchObject({ method: "QUERY", path: "/todos/grid/export", body: request });
    expect(server.requests.at(0)?.headers["accept"]).toBe("text/csv, application/json");
    expect(client.api.todoGrid.export.pathKey()).toEqual(["todoGrid", "export"]);
  });

  it("fails with the API's error, or with the status when there is no envelope", async () => {
    const refused = setUp(() => failure("FORBIDDEN", "No"));
    expect(await failureOf(refused.client.api.todoGrid.export.call({ body: request }))).toMatchObject({
      code: "FORBIDDEN",
      status: 403,
    });
    const broken = setUp(() => new Response("<html>", { status: 502 }));
    expect(await failureOf(broken.client.api.todoGrid.export.call({ body: request }))).toMatchObject({
      reason: "rejected",
      status: 502,
    });
  });

  it("refuses input the contract refuses, without sending it", async () => {
    const { server, client } = setUp(() => new Response(""));
    const invalid = client.api.todoGrid.export.call({ body: { ...request, timeZone: "Mars/Olympus" } });
    expect(await failureOf(invalid)).toMatchObject({ reason: "invalid" });
    expect(server.requests).toHaveLength(0);
  });

  it("is cancelled by its signal, before it is sent and while the file arrives", async () => {
    const before = new AbortController();
    before.abort();
    const idle = setUp(() => new Response(""));
    expect(await failureOf(idle.client.api.todoGrid.export.call({ body: request }, { signal: before.signal }))).toMatchObject({
      reason: "cancelled",
    });

    const held = hold<string>();
    const during = new AbortController();
    const reading = setUp(
      () => new Response(""),
      async () => ({ ok: true, status: 200, body: null, text: async (): Promise<string> => held.promise }),
    );
    const call = reading.client.api.todoGrid.export.call({ body: request }, { signal: during.signal });
    await Promise.resolve();
    during.abort();
    held.reject(new Error("The body stopped"));
    expect(await failureOf(call)).toMatchObject({ reason: "cancelled" });
  });

  it("counts a connection lost while the file arrives as no answer", async () => {
    const { client } = setUp(
      () => new Response(""),
      async () => ({
        ok: true,
        status: 200,
        body: null,
        text: async (): Promise<string> => {
          throw new Error("The connection was reset");
        },
      }),
    );
    expect(await failureOf(client.api.todoGrid.export.call({ body: request }))).toMatchObject({ reason: "undelivered" });
  });
});

describe("Connection.download", () => {
  it("asks for a file without a body with GET and no content type", async () => {
    const report = defineDownload({
      method: "GET",
      path: "/reports/daily",
      input: {},
      mediaType: "text/plain",
      fileName: "daily.txt",
    });
    const server = new FakeApi(() => new Response("done"));
    const connection = new Connection({ ...clientConfig(server), headers: () => ({}), timeoutMs: 1000 });
    expect(await connection.download(report, {}, {})).toBe("done");
    expect(server.requests.at(0)).toMatchObject({ method: "GET", path: "/reports/daily", body: undefined });
    expect(server.requests.at(0)?.headers).toEqual({ accept: "text/plain, application/json" });
  });
});

describe("the grid endpoints on the client", () => {
  it("has the todos' grid and the generated records, each under its own resource", () => {
    const { client } = setUp(() => new Response(""));
    const { todoGrid, generatedRecords } = client.api;
    expect(todoGrid.pathKey()).toEqual(["todoGrid"]);
    expect(
      todoGrid.page.queryKey({ body: { ...request, pagination: { kind: "offset", pageIndex: 0, pageSize: 20 }, grouping: [] } }),
    ).toEqual(expect.arrayContaining(["todoGrid", "page", "query"]));
    expect(todoGrid.facets.pathKey()).toEqual(["todoGrid", "facets"]);
    expect([todoGrid.update.mutationKey(), todoGrid.remove.mutationKey()]).toEqual([
      ["todoGrid", "update"],
      ["todoGrid", "remove"],
    ]);
    expect(generatedRecords.page.pathKey()).toEqual(["generatedRecords", "page"]);
    expect(generatedRecords.pathKey()).toEqual(["generatedRecords"]);
  });

  it("has the showcase datasets under their own resource", () => {
    const { showcaseDatasets } = setUp(() => new Response("")).client.api;
    expect(showcaseDatasets.pathKey()).toEqual(["showcaseDatasets"]);
    expect([showcaseDatasets.analytics.pathKey(), showcaseDatasets.changeRow.mutationKey()]).toEqual([
      ["showcaseDatasets", "analytics"],
      ["showcaseDatasets", "changeRow"],
    ]);
  });
});
