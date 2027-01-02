import {
  type GridAnalyticsGroupsRequest,
  type GridAnalyticsRequest,
  GridAnalyticsRequestSchema,
  type GridAnalyticsResult,
  gridContract,
  type Todo,
} from "@repo/contracts";
import { describe, expect, it } from "vite-plus/test";

import { clientConfig, FakeApi, failure, type ReceivedCall, success } from "../../../test/fake-api.js";
import { createApiClient } from "../../api-client.js";
import { createGridAnalyticsAdapter } from "../grid-analytics-adapter.js";

const request: GridAnalyticsGroupsRequest = {
  kind: "groups",
  match: { filter: null, search: "" },
  levels: [{ field: "done", sort: [] }],
  measures: [],
  rowSorting: [],
  grandTotal: false,
  expansion: { default: "collapsed", except: [] },
  pageSizes: [50],
  groupPageSizes: [],
  cursors: [],
};

const answer: GridAnalyticsResult<Todo> = {
  kind: "groups",
  rowCount: 3,
  childCount: 1,
  total: null,
  idField: "id",
  children: {
    kind: "groups",
    nextCursor: null,
    groups: [
      {
        key: { kind: "value", value: "false" },
        path: [{ kind: "value", value: "false" }],
        conditions: [{ kind: "condition", field: "done", operator: "eq", value: false }],
        rowCount: 3,
        childCount: 3,
        aggregates: [],
        children: null,
      },
    ],
  },
};

/** A fake analytics endpoint that remembers each request. */
function analyticsApi(): { api: FakeApi; asked: GridAnalyticsRequest[] } {
  const asked: GridAnalyticsRequest[] = [];
  const api = new FakeApi((call: ReceivedCall) => {
    asked.push(GridAnalyticsRequestSchema.parse(call.body));
    return success(gridContract.todoGrid.analytics, answer);
  });
  return { api, asked };
}

describe("createGridAnalyticsAdapter", () => {
  it("asks the endpoint once for a request, answers from the cache while fresh, and peeks at what it holds", async () => {
    const { api, asked } = analyticsApi();
    const port = createGridAnalyticsAdapter(createApiClient(clientConfig(api)), (calls) => calls.todoGrid.analytics);

    expect(port.peek(request)).toBeNull();
    expect(await port.analyse(request, {})).toEqual({ ok: true, value: answer });
    expect(await port.analyse(request, {})).toEqual({ ok: true, value: answer });
    expect(asked).toEqual([request]);
    expect(api.requests.map(({ method, path }) => `${method} ${path}`)).toEqual(["QUERY /todos/analytics"]);
    expect(port.peek(request)).toEqual(answer);
  });

  it("tells its listeners when an answer it gave is invalidated, and only then", async () => {
    const { api } = analyticsApi();
    const client = createApiClient(clientConfig(api));
    const port = createGridAnalyticsAdapter(client, (calls) => calls.todoGrid.analytics);
    let told = 0;
    const stop = port.subscribe((): void => {
      told += 1;
    });
    await client.queryClient.invalidateQueries({ queryKey: ["todoGrid"] });
    expect(told).toBe(0);
    await port.analyse(request, {});
    await client.queryClient.invalidateQueries({ queryKey: ["todos"] });
    expect(told).toBe(0);
    await client.queryClient.invalidateQueries({ queryKey: ["todoGrid"], refetchType: "none" });
    expect(told).toBe(1);
    stop();
    await client.queryClient.invalidateQueries({ queryKey: ["todoGrid"], refetchType: "none" });
    expect(told).toBe(1);
  });

  it("sends group filters and a percentage's base as asked, and reads what the filters hid", async () => {
    const filtered: GridAnalyticsGroupsRequest = {
      ...request,
      measures: [
        {
          id: "n",
          field: "priority",
          aggregations: ["sum", "percentOfTotal"],
          scale: 4,
          rounding: "half-even",
          percentOf: "parent",
        },
      ],
      having: [{ depth: 0, measure: "n", aggregator: "sum", operator: "gt", value: "2.5" }],
    };
    const hidden: GridAnalyticsResult<Todo> = { ...answer, hidden: { groups: 1, rows: 2 } };
    const asked: GridAnalyticsRequest[] = [];
    const api = new FakeApi((call: ReceivedCall) => {
      asked.push(GridAnalyticsRequestSchema.parse(call.body));
      return success(gridContract.todoGrid.analytics, hidden);
    });
    const port = createGridAnalyticsAdapter(createApiClient(clientConfig(api)), (calls) => calls.todoGrid.analytics);

    expect(await port.analyse(filtered, {})).toEqual({ ok: true, value: hidden });
    expect(asked).toEqual([filtered]);
  });

  it("preloads an answer once for a server render, then not while the cache holds it or after it failed", async () => {
    const { api, asked } = analyticsApi();
    const client = createApiClient(clientConfig(api));
    const port = createGridAnalyticsAdapter(client, (calls) => calls.todoGrid.analytics);
    let told = 0;
    port.subscribe((): void => {
      told += 1;
    });

    const waiting = port.preload(request);
    expect(port.preload(request)).toBe(waiting);
    await waiting;
    expect(asked).toEqual([request]);
    expect(port.preload(request)).toBeNull();
    expect(port.peek(request)).toEqual(answer);
    await client.queryClient.invalidateQueries({ queryKey: ["todoGrid"], refetchType: "none" });
    expect(told).toBe(1);

    const refused = new FakeApi(() => failure("VALIDATION_FAILED", "No"));
    const failing = createGridAnalyticsAdapter(createApiClient(clientConfig(refused)), (calls) => calls.todoGrid.analytics, {
      retry: 0,
    });
    await failing.preload(request);
    expect(failing.preload(request)).toBeNull();
  });

  it("fails as the read port does", async () => {
    const refused = new FakeApi(() => failure("VALIDATION_FAILED", "No column title can be grouped by"));
    const port = createGridAnalyticsAdapter(createApiClient(clientConfig(refused)), (calls) => calls.todoGrid.analytics, {
      retry: 0,
    });

    expect(await port.analyse(request, {})).toEqual({
      ok: false,
      error: { code: "invalid-query", message: "No column title can be grouped by" },
    });
  });
});
