import {
  type GridFacetRequest,
  type GridFacets,
  GridFacetRequestSchema,
  type GridFilterGroup,
  gridContract,
} from "@repo/contracts";
import { describe, expect, it, vi } from "vite-plus/test";

import { clientConfig, FakeApi, failure, hold, type ReceivedCall, success } from "../../../test/fake-api.js";
import { createApiClient } from "../../api-client.js";
import { createGridFacetAdapter } from "../grid-facet-adapter.js";

const done: GridFilterGroup = {
  kind: "group",
  combinator: "and",
  children: [{ kind: "condition", field: "done", operator: "eq", value: false }],
};

/** A fake facets endpoint that counts one value per field asked for, and remembers each request. */
function facetsApi(): { api: FakeApi; asked: GridFacetRequest[] } {
  const asked: GridFacetRequest[] = [];
  const api = new FakeApi((call: ReceivedCall) => {
    const request = GridFacetRequestSchema.parse(call.body);
    asked.push(request);
    const answer: GridFacets = {
      facets: request.fields.map((field) => ({
        field,
        values: [{ value: `${field}:${request.fields.length}`, count: 1 }],
        otherCount: 0,
      })),
    };
    return success(gridContract.todoGrid.facets, answer);
  });
  return { api, asked };
}

describe("createGridFacetAdapter", () => {
  it("asks once for every field, the server counting each without its own filter, and not again while fresh", async () => {
    const { api, asked } = facetsApi();
    const port = createGridFacetAdapter(createApiClient(clientConfig(api)), (calls) => calls.todoGrid.facets);
    const request: GridFacetRequest = { match: { filter: done, search: "milk" }, fields: ["done", "title"] };
    expect(await port.facets(request, {})).toEqual({
      ok: true,
      value: {
        facets: [
          { field: "done", values: [{ value: "done:2", count: 1 }], otherCount: 0 },
          { field: "title", values: [{ value: "title:2", count: 1 }], otherCount: 0 },
        ],
      },
    });
    await port.facets(request, {});
    expect(asked).toEqual([request]);
    expect(api.requests.map(({ method, path }) => `${method} ${path}`)).toEqual(["QUERY /todos/grid/facets"]);
  });

  it("fails as the read port does, and is cancelled by its signal", async () => {
    const refused = new FakeApi(() => failure("FORBIDDEN", "No"));
    const port = createGridFacetAdapter(createApiClient(clientConfig(refused)), (calls) => calls.todoGrid.facets, { retry: 0 });
    const request: GridFacetRequest = { match: { filter: done, search: "" }, fields: ["done", "title"] };
    expect(await port.facets(request, {})).toEqual({ ok: false, error: { code: "forbidden", message: "No" } });

    const held = hold<Response>();
    const waiting = new FakeApi(async () => held.promise);
    const slow = createGridFacetAdapter(createApiClient(clientConfig(waiting)), (calls) => calls.todoGrid.facets);
    const controller = new AbortController();
    const result = slow.facets(request, { signal: controller.signal });
    await vi.waitFor(() => expect(waiting.calls).toHaveLength(1));
    controller.abort();
    expect(await result).toEqual({ ok: false, error: { code: "aborted", message: "The load was cancelled" } });
  });
});
