import { describe, expect, it } from "vite-plus/test";

import { iso4217CurrencyMinorUnitLookup } from "../../adapters/iso-4217-currency-lookup";
import type { AggregateValue } from "../../aggregation/aggregate-value";
import { toWireAggregateValue } from "../../aggregation/server";
import type { CurrencyUnit } from "../../money/currency";
import { pivotRows, type PivotAxisNode, type PivotField, type PivotResult } from "../pivot";
import { PivotConfigSchema, type PivotConfig, type PivotConfigInput } from "../pivot-config";
import { loadServerPivot, planServerPivot, serverPivotResult, type ServerPivotSource } from "../server-pivot";
import { createLocalAggregateSource } from "./local-aggregate-source";

const MYR: CurrencyUnit = { code: "MYR", exponent: 2 };

/** One sale. */
interface Sale {
  readonly region: string | null;
  readonly quarter: string;
  readonly channel: string;
  readonly amount: string | null;
  readonly minor: number | null;
}

const SALES: readonly Sale[] = [
  { region: "North", quarter: "Q1", channel: "web", amount: "100.00", minor: 10_000 },
  { region: "North", quarter: "Q1", channel: "store", amount: "50.50", minor: 5050 },
  { region: "North", quarter: "Q2", channel: "web", amount: "25.25", minor: 2525 },
  { region: "South", quarter: "Q1", channel: "web", amount: "10.00", minor: 1000 },
  { region: "South", quarter: "Q3", channel: "store", amount: "0.10", minor: 10 },
  { region: null, quarter: "Q2", channel: "web", amount: "5", minor: 500 },
  { region: "South", quarter: "Q2", channel: "store", amount: null, minor: null },
];

const FIELDS: readonly PivotField<Sale>[] = [
  { id: "region", dimension: (sale) => sale.region },
  { id: "quarter", dimension: (sale) => sale.quarter },
  { id: "channel", dimension: (sale) => sale.channel },
  { id: "amount", measure: { kind: "decimal", read: (sale) => sale.amount } },
  { id: "revenue", measure: { kind: "money", unit: MYR, read: (sale) => sale.minor } },
];

/** The local aggregation source over the sales, as a bound server pivot source. */
function localSource(rows: readonly Sale[] = SALES): ServerPivotSource {
  const source = createLocalAggregateSource<Sale, null>(rows, { fields: FIELDS });
  return { aggregate: (request, options) => source.aggregate(null, request, options) };
}

/** A configuration from its written form. */
function config(input: Omit<PivotConfigInput, "version">): PivotConfig {
  return PivotConfigSchema.parse({ version: 1, ...input });
}

/** Every node of an axis, depth first. */
function everyNode(nodes: readonly PivotAxisNode[]): PivotAxisNode[] {
  return nodes.flatMap((node) => [node, ...everyNode(node.children)]);
}

/** An axis as comparable text: id, count, collapsed. */
function axisText(nodes: readonly PivotAxisNode[]): string[] {
  return everyNode(nodes).map((node) => `${node.id}:${node.field}:${String(node.rowCount)}${node.collapsed ? ":c" : ""}`);
}

/** An aggregate as comparable wire text. */
function valueText(value: AggregateValue): string {
  return JSON.stringify(toWireAggregateValue(value));
}

/** Every cell of a pivot, every row node (and all rows) by every column node (and all columns), as text. */
function cellsText(result: PivotResult): string[] {
  const rows = [null, ...everyNode(result.rows.nodes).map((node) => node.id)];
  const columns = [null, ...everyNode(result.columns.nodes).map((node) => node.id)];
  return rows.flatMap((row) =>
    columns.flatMap((column) =>
      result.measures.map((measure) => {
        const cell = result.cell(row, column, measure.value, measure.aggregator);
        return `${row ?? "*"}|${column ?? "*"}|${measure.value}.${measure.aggregator}=${valueText(cell.value)}#${String(cell.rowCount)}`;
      }),
    ),
  );
}

/** Loads a server pivot and fails the test when it does not load. */
async function load(pivot: PivotConfig, source: ServerPivotSource = localSource()): Promise<PivotResult> {
  const loaded = await loadServerPivot(source, pivot, {
    signal: new AbortController().signal,
    lookup: iso4217CurrencyMinorUnitLookup,
  });
  if (!loaded.ok) {
    throw new Error(loaded.issues.join("\n"));
  }
  return loaded.value;
}

const CROSS_TAB_INPUT: Omit<PivotConfigInput, "version"> = {
  rows: [{ field: "region" }, { field: "channel" }],
  columns: [{ field: "quarter" }],
  values: [
    { id: "amount", field: "amount", aggregations: ["sum", "count"] },
    { id: "revenue", field: "revenue", aggregations: ["sum"] },
  ],
  collapsed: { rows: ['["vNorth"]'], columns: [] },
};

const CROSS_TAB = config(CROSS_TAB_INPUT);

describe("server pivots", () => {
  it("asks for one grouping per row depth by column depth, the grand total in the first only", () => {
    const plan = planServerPivot(CROSS_TAB);
    expect(plan.map((step) => `${String(step.rowDepth)}x${String(step.columnDepth)}`)).toEqual([
      "0x0",
      "0x1",
      "1x0",
      "1x1",
      "2x0",
      "2x1",
    ]);
    expect(plan.map((step) => step.request.totals.grand)).toEqual([true, false, false, false, false, false]);
    expect(plan.at(1)?.request.groupBy.map((level) => level.field)).toEqual(["quarter"]);
    expect(plan.at(5)?.request).toMatchObject({
      groupBy: [{ field: "region" }, { field: "channel" }],
      pivotBy: [{ field: "quarter" }],
    });
    expect(planServerPivot(config({ rows: [{ field: "region" }] }))).toEqual([]);
  });

  it("asks for a weighted average with the field that weighs it", () => {
    const weighed = config({
      ...CROSS_TAB_INPUT,
      values: [{ id: "amount", field: "amount", aggregations: ["weightedAverage"], weightField: "revenue" }],
    });
    expect(planServerPivot(weighed).at(0)?.request.measures).toEqual([
      {
        id: "amount",
        field: "amount",
        weightField: "revenue",
        aggregations: [{ aggregator: "weightedAverage", scale: undefined, rounding: undefined }],
      },
    ]);
  });

  it("gives exactly the local pivot: the same axes, counts and every cell, collapsed groups included", async () => {
    const server = await load(CROSS_TAB);
    const local = pivotRows(SALES, CROSS_TAB, { fields: FIELDS });
    expect(axisText(server.rows.nodes)).toEqual(axisText(local.rows.nodes));
    expect(axisText(server.columns.nodes)).toEqual(axisText(local.columns.nodes));
    expect(server.rows.leaves.map((leaf) => leaf.id)).toEqual(local.rows.leaves.map((leaf) => leaf.id));
    expect(server.measures).toEqual(local.measures);
    expect(cellsText(server)).toEqual(cellsText(local));
    expect(server.counts).toEqual({ input: 7, filteredOut: 0, hiddenByValueFilter: 0, included: 7 });
    expect(server.cell('["vNorth"]', '["vQ1"]', "amount", "sum").value).toMatchObject({ kind: "decimal" });
    expect(valueText(server.cell(null, null, "revenue", "sum").value)).toBe('{"kind":"money","currency":"MYR","minor":"19085"}');
    expect(server.warnings).toEqual([]);
    expect(server.cell("nowhere", null, "amount", "sum")).toEqual({ value: { kind: "empty" }, rowCount: 0 });
    expect(server.cell(null, null, "amount", "median").value).toEqual({ kind: "empty" });
    expect(server.cell('["vNorth"]', '["vQ3"]', "nothing", "count").value).toEqual({ kind: "count", value: 0 });
  });

  it("sorts rows by a value's row totals and columns by key, as the server ordered them", async () => {
    const pivot = config({
      rows: [{ field: "region", sort: { by: "value", value: "amount", aggregator: "sum", direction: "desc" } }],
      columns: [{ field: "quarter", sort: { by: "key", direction: "desc" } }],
      values: [{ id: "amount", field: "amount", aggregations: ["sum"] }],
    });
    const server = await load(pivot);
    expect(server.rows.leaves.map((leaf) => leaf.id)).toEqual(['["vNorth"]', '["vSouth"]', '["n"]']);
    expect(server.columns.leaves.map((leaf) => leaf.id)).toEqual(['["vQ3"]', '["vQ2"]', '["vQ1"]']);
  });

  it("counts the columns past the limit, and the records of each row in them", async () => {
    const server = await load(config({ ...CROSS_TAB_INPUT, collapsed: { rows: [], columns: [] }, maxColumns: 2 }));
    expect(server.columns.leaves.map((leaf) => leaf.id)).toEqual(['["vQ1"]', '["vQ2"]']);
    expect(server.truncation).toEqual({ limit: 2, totalColumns: 3, shownColumns: 2, hiddenColumns: 1, hiddenRecords: 1 });
    expect(server.overflow('["vSouth"]', "amount", "sum")).toEqual({ value: { kind: "empty" }, rowCount: 1 });
    expect(server.overflow('["vNorth"]', "amount", "sum").rowCount).toBe(0);
    expect(server.warnings.map((warning) => warning.code)).toEqual(["columns-truncated"]);
  });

  it("warns about what a server cannot apply, rather than applying it silently", async () => {
    const server = await load(
      config({
        rows: [{ field: "region", sort: { by: "first-seen" } }],
        columns: [{ field: "quarter", sort: { by: "first-seen" } }],
        values: [{ id: "amount", field: "amount", aggregations: ["sum"], percentOf: "row" }],
        filters: [{ field: "region", exclude: [{ kind: "null" }] }],
        valueFilters: [{ value: "amount", aggregator: "sum", operator: "gt", operand: "1" }],
      }),
    );
    expect(server.warnings.map((warning) => warning.code)).toEqual([
      "unknown-field",
      "unknown-value-filter",
      "unknown-aggregator",
      "unknown-sort-value",
      "unknown-sort-value",
    ]);
    expect(server.config.filters).toEqual([]);
    expect(server.rows.leaves).toHaveLength(3);
  });

  it("says how many groups the server left out past its limit", async () => {
    const loaded = await loadServerPivot(localSource(), CROSS_TAB, {
      signal: new AbortController().signal,
      lookup: iso4217CurrencyMinorUnitLookup,
      maxGroups: 2,
    });
    expect(loaded.ok && loaded.value.serverTruncated).toEqual({ hiddenGroups: 14, hiddenRows: 15 });
  });

  it("fails with the issues of an answer that does not parse, and rejects when aborted", async () => {
    const broken: ServerPivotSource = { aggregate: async () => ({ groups: [], total: { rowCount: -1, aggregates: [] } }) };
    const loaded = await loadServerPivot(broken, CROSS_TAB, {
      signal: new AbortController().signal,
      lookup: iso4217CurrencyMinorUnitLookup,
    });
    expect(loaded.ok).toBe(false);
    expect(loaded.ok ? [] : loaded.issues.at(0)).toMatch(/^Request 1: total\.rowCount/u);
    const controller = new AbortController();
    controller.abort(new Error("stop"));
    await expect(load(CROSS_TAB, localSource())).resolves.toBeDefined();
    await expect(
      loadServerPivot(localSource(), CROSS_TAB, { signal: controller.signal, lookup: iso4217CurrencyMinorUnitLookup }),
    ).rejects.toThrow("stop");
  });

  it("reads answers with no total and no groups as an empty pivot", () => {
    const result = serverPivotResult(CROSS_TAB, []);
    expect(result.rows.nodes).toEqual([]);
    expect(result.count(null, null)).toBe(0);
    expect(result.truncation).toBeNull();
    expect(result.serverTruncated).toBeNull();
  });
});
