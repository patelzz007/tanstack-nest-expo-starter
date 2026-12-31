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
  it("asks once for the unconstrained fields and once for each constrained one, without its own conditions", async () => {
    const { api, asked } = facetsApi();
    const port = createGridFacetAdapter(createApiClient(clientConfig(api)), (calls) => calls.todoGrid.facets);
    const result = await port.facets({ match: { filter: done, search: "milk" }, fields: ["done", "title", "createdAt"] }, {});
    expect(result).toEqual({
      ok: true,
      value: {
        facets: [
          { field: "done", values: [{ value: "done:1", count: 1 }], otherCount: 0 },
          { field: "title", values: [{ value: "title:2", count: 1 }], otherCount: 0 },
          { field: "createdAt", values: [{ value: "createdAt:2", count: 1 }], otherCount: 0 },
        ],
      },
    });
    expect(asked).toEqual(
      expect.arrayContaining([
        { match: { filter: done, search: "milk" }, fields: ["title", "createdAt"] },
        { match: { filter: null, search: "milk" }, fields: ["done"] },
      ]),
    );
    expect(api.requests.every((request) => request.path === "/todos/grid/facets")).toBe(true);
  });

  it("asks once when the filter constrains none of the fields, and again not while the answer is fresh", async () => {
    const { api, asked } = facetsApi();
    const port = createGridFacetAdapter(createApiClient(clientConfig(api)), (calls) => calls.todoGrid.facets);
    const request: GridFacetRequest = { match: { filter: null, search: "" }, fields: ["done", "title"] };
    await port.facets(request, {});
    await port.facets(request, {});
    expect(asked).toHaveLength(1);
  });

  it("leaves out a facet the server did not give, when every field asked for is constrained", async () => {
    const api = new FakeApi(() => success(gridContract.todoGrid.facets, { facets: [] }));
    const port = createGridFacetAdapter(createApiClient(clientConfig(api)), (calls) => calls.todoGrid.facets);
    expect(await port.facets({ match: { filter: done, search: "" }, fields: ["done"] }, {})).toEqual({
      ok: true,
      value: { facets: [] },
    });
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
    await vi.waitFor(() => expect(waiting.calls).toHaveLength(2));
    controller.abort();
    expect(await result).toEqual({ ok: false, error: { code: "aborted", message: "The load was cancelled" } });
  });
});
