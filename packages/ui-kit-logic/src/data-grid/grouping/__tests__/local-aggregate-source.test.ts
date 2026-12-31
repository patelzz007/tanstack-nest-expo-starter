import { GridAggregateRequestSchema, type GridAggregateRequestInput, type GridAggregateResponse } from "@repo/contracts";
import { describe, expect, it } from "vite-plus/test";

import type { AggregateValue } from "../../aggregation/aggregate-value";
import { readGridAggregateResponse } from "../../aggregation/server";
import { createLocalAggregateSource, type LocalAggregateField } from "../local-aggregate-source";

/** One sale. Sums by region: North 150.5 (Q1 100, Q2 50.5), South 10 (Q1). */
interface Sale {
  readonly region: string;
  readonly quarter: string;
  readonly amount: string;
}

const SALES: readonly Sale[] = [
  { region: "North", quarter: "Q1", amount: "100" },
  { region: "South", quarter: "Q1", amount: "10" },
  { region: "North", quarter: "Q2", amount: "50.5" },
];

const FIELDS: readonly LocalAggregateField<Sale>[] = [
  { id: "region", dimension: (sale) => sale.region },
  { id: "quarter", dimension: (sale) => sale.quarter },
  { id: "amount", measure: { kind: "decimal", read: (sale) => sale.amount } },
];

const LOOKUP = { minorUnitExponent: (): undefined => undefined };

const SUM = { id: "amount", field: "amount", aggregations: [{ aggregator: "sum" }] };

/** Asks the local source, with `query` as the region to keep (`*` for all). */
async function ask(
  request: GridAggregateRequestInput,
  query = "*",
  signal = new AbortController().signal,
): Promise<GridAggregateResponse> {
  const source = createLocalAggregateSource<Sale, string>(SALES, {
    fields: FIELDS,
    matches: (sale, region) => region === "*" || sale.region === region,
  });
  return source.aggregate(query, GridAggregateRequestSchema.parse(request), { signal });
}

/** An aggregate as text. */
function show(value: AggregateValue | undefined): string {
  if (value === undefined) {
    return "missing";
  }
  return value.kind === "decimal" ? value.value.toString() : value.kind === "error" ? `error:${value.code}` : value.kind;
}

/** `id=sum` for every group of a response. */
function sums(response: GridAggregateResponse): string[] {
  const read = readGridAggregateResponse(response, LOOKUP);
  return read.ok
    ? read.value.groups.map((group) => `${group.id}=${show(group.aggregates.at(0)?.value)}`)
    : read.issues.map(String);
}

describe("the local aggregate source", () => {
  it("answers with every level's groups and the grand total, in wire form", async () => {
    const response = await ask({ groupBy: [{ field: "region" }], measures: [SUM] });
    expect(sums(response)).toEqual(['["vNorth"]=150.5', '["vSouth"]=10']);
    expect(response.total?.rowCount).toBe(3);
    expect(response.total?.aggregates).toEqual([
      { measure: "amount", aggregator: "sum", value: { kind: "decimal", value: "160.5" } },
    ]);
    expect(response.truncated).toBeNull();
  });

  it("splits a pivot's column path from its row path, with subtotals or leaves only", async () => {
    const withSubtotals = await ask({ groupBy: [{ field: "region" }], pivotBy: [{ field: "quarter" }], measures: [SUM] });
    expect(sums(withSubtotals)).toEqual([
      '["vNorth"]=150.5',
      '["vNorth","vQ1"]=100',
      '["vNorth","vQ2"]=50.5',
      '["vSouth"]=10',
      '["vSouth","vQ1"]=10',
    ]);
    expect(withSubtotals.groups.at(1)?.columnPath).toEqual([{ kind: "value", value: "Q1" }]);
    const leaves = await ask({
      groupBy: [{ field: "region" }],
      pivotBy: [{ field: "quarter" }],
      measures: [SUM],
      totals: { subtotals: false, grand: false },
    });
    expect(sums(leaves)).toEqual(['["vNorth","vQ1"]=100', '["vNorth","vQ2"]=50.5', '["vSouth","vQ1"]=10']);
    expect(leaves.total).toBeNull();
  });

  it("sorts by an aggregate, and stops at the group limit, counting what it left out", async () => {
    const response = await ask({
      groupBy: [{ field: "region", sort: { by: "aggregate", measure: "amount", aggregator: "sum" } }],
      measures: [SUM],
      maxGroups: 1,
    });
    expect(sums(response)).toEqual(['["vSouth"]=10']);
    expect(response.truncated).toEqual({ hiddenGroups: 1, hiddenRows: 2 });
  });

  it("aggregates only the records the query matches", async () => {
    const response = await ask({ groupBy: [{ field: "region" }], measures: [SUM] }, "South");
    expect(sums(response)).toEqual(['["vSouth"]=10']);
  });

  it("leaves out levels on unknown fields, and says a measure on one does not apply", async () => {
    const response = await ask({
      groupBy: [{ field: "nowhere" }, { field: "region" }],
      measures: [{ id: "ghost", field: "ghost", aggregations: [{ aggregator: "sum" }] }],
    });
    expect(sums(response)).toEqual(['["vNorth"]=error:unsupported-measure', '["vSouth"]=error:unsupported-measure']);
  });

  it("matches every record when it has no query filter", async () => {
    const source = createLocalAggregateSource<Sale, null>(SALES, { fields: FIELDS });
    const response = await source.aggregate(null, GridAggregateRequestSchema.parse({ measures: [SUM] }), {
      signal: new AbortController().signal,
    });
    expect(response.groups).toEqual([]);
    expect(response.total?.rowCount).toBe(3);
  });

  it("rejects when the request is cancelled", async () => {
    const controller = new AbortController();
    controller.abort(new Error("stale"));
    await expect(ask({ measures: [SUM] }, "*", controller.signal)).rejects.toThrow("stale");
  });
});
