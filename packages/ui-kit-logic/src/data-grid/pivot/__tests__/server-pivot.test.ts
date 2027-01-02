import { describe, expect, it } from "vite-plus/test";

import { iso4217CurrencyMinorUnitLookup } from "../../adapters/iso-4217-currency-lookup";
import type { AggregateValue } from "../../aggregation/aggregate-value";
import { toWireAggregateValue } from "../../aggregation/server";
import { groupKeyToken, toGroupKey } from "../../grouping/group-key";
import type { CurrencyUnit } from "../../money/currency";
import type { PivotAxisNode, PivotResult } from "../pivot";
import { PivotConfigSchema, type PivotConfig, type PivotConfigInput } from "../pivot-config";
import {
  loadServerPivot,
  peekServerPivot,
  planServerPivot,
  planServerPivotOverflow,
  preloadServerPivot,
  resolvePivotConfig,
  serverPivotResult,
  type ServerPivotRequestBody,
  type ServerPivotResponse,
  type ServerPivotSource,
} from "../server-pivot";
import { createLocalAggregateSource, type LocalAggregateField } from "./local-aggregate-source";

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

const FIELDS: readonly LocalAggregateField<Sale>[] = [
  { id: "region", dimension: (sale) => sale.region },
  { id: "quarter", dimension: (sale) => sale.quarter },
  { id: "channel", dimension: (sale) => sale.channel },
  { id: "amount", measure: { kind: "decimal", read: (sale) => sale.amount } },
  { id: "revenue", measure: { kind: "money", unit: MYR, read: (sale) => sale.minor } },
];

/** Whether a sale is in one of the column groups of a request's scope (by quarter, the one column dimension here). */
function inScope(sale: Sale, request: ServerPivotRequestBody): boolean {
  const paths = request.columnScope?.paths ?? [];
  const token = groupKeyToken(toGroupKey(sale.quarter));
  return paths.some((path) => path.length === 1 && groupKeyToken(path.at(0) ?? { kind: "null" }) === token);
}

/**
 * The in-memory aggregation double over the sales, as a bound server pivot source. It works a column scope out (the
 * one column dimension is the quarter); value filters are the server's, and the tests that send them answer them.
 */
function localSource(rows: readonly Sale[] = SALES): ServerPivotSource {
  return {
    aggregate: (request, options) => {
      const scoped = request.columnScope === undefined ? rows : rows.filter((sale) => inScope(sale, request));
      return createLocalAggregateSource<Sale, null>(scoped, { fields: FIELDS }).aggregate(null, request, options);
    },
  };
}

/** A source over `inner` that remembers each answer, and can peek and preload them, as a cache does. */
function cachedSource(inner: ServerPivotSource = localSource()): ServerPivotSource & { readonly asked: string[] } {
  const held = new Map<string, ServerPivotResponse>();
  const asked: string[] = [];
  const signal = new AbortController().signal;
  return {
    asked,
    aggregate: async (request, options) => {
      const response = await inner.aggregate(request, options);
      held.set(JSON.stringify(request), response);
      return response;
    },
    peek: (request) => held.get(JSON.stringify(request)) ?? null,
    preload: (request) => {
      const key = JSON.stringify(request);
      if (held.has(key)) return null;
      asked.push(key);
      return inner.aggregate(request, { signal }).then((response): void => void held.set(key, response));
    },
  };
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
    expect(plan.at(0)?.request.valueFilters).toBeUndefined();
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

  it("reads the axes, the counts and every cell from the answers, collapsed groups included", async () => {
    const server = await load(CROSS_TAB);
    expect(axisText(server.rows.nodes)).toEqual([
      '["vNorth"]:region:3:c',
      '["vNorth","vstore"]:channel:1',
      '["vNorth","vweb"]:channel:2',
      '["vSouth"]:region:3',
      '["vSouth","vstore"]:channel:2',
      '["vSouth","vweb"]:channel:1',
      '["n"]:region:1',
      '["n","vweb"]:channel:1',
    ]);
    expect(axisText(server.columns.nodes)).toEqual(['["vQ1"]:quarter:3', '["vQ2"]:quarter:3', '["vQ3"]:quarter:1']);
    expect(server.rows.leaves.map((leaf) => leaf.id)).toEqual([
      '["vNorth"]',
      '["vSouth","vstore"]',
      '["vSouth","vweb"]',
      '["n","vweb"]',
    ]);
    expect(server.measures).toEqual([
      { value: "amount", aggregator: "sum", label: undefined },
      { value: "amount", aggregator: "count", label: undefined },
      { value: "revenue", aggregator: "sum", label: undefined },
    ]);
    expect(cellsText(server)).toContain('["vNorth"]|["vQ1"]|revenue.sum={"kind":"money","currency":"MYR","minor":"15050"}#2');
    expect(server.counts).toEqual({ input: 7, filteredOut: 0, hiddenByValueFilter: 0, included: 7 });
    expect(server.cell('["vNorth"]', '["vQ1"]', "amount", "sum").value).toMatchObject({ kind: "decimal" });
    expect(valueText(server.cell(null, null, "revenue", "sum").value)).toBe('{"kind":"money","currency":"MYR","minor":"19085"}');
    expect(server.warnings).toEqual([]);
    expect(server.cell("nowhere", null, "amount", "sum")).toEqual({ value: { kind: "empty" }, rowCount: 0 });
    expect(server.cell(null, null, "amount", "median").value).toEqual({ kind: "empty" });
    expect(server.cell('["vNorth"]', '["vQ3"]', "nothing", "count").value).toEqual({ kind: "count", value: 0 });
    expect(server.cell('["vNorth"]', '["vQ3"]', "nothing", "distinctCount").value).toEqual({ kind: "count", value: 0 });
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

  it("asks for the columns past the limit in a second round, and holds their exact aggregates per row", async () => {
    const truncated = config({ ...CROSS_TAB_INPUT, collapsed: { rows: [], columns: [] }, maxColumns: 2 });
    const server = await load(truncated);
    expect(server.columns.leaves.map((leaf) => leaf.id)).toEqual(['["vQ1"]', '["vQ2"]']);
    expect(server.truncation).toEqual({ limit: 2, totalColumns: 3, shownColumns: 2, hiddenColumns: 1, hiddenRecords: 1 });
    expect(valueText(server.overflow('["vSouth"]', "revenue", "sum").value)).toBe(
      '{"kind":"money","currency":"MYR","minor":"10"}',
    );
    expect(server.overflow('["vSouth"]', "amount", "count")).toEqual({ value: { kind: "count", value: 1 }, rowCount: 1 });
    expect(server.overflow(null, "amount", "count").rowCount).toBe(1);
    expect(server.overflow('["vNorth"]', "amount", "sum")).toEqual({ value: { kind: "empty" }, rowCount: 0 });
    expect(server.warnings.map((warning) => warning.message)).toEqual([
      "The pivot has 3 columns; 1 past the limit of 2 are summed in the overflow column (1 records).",
    ]);
  });

  it("warns about what a server cannot apply, rather than applying it silently", async () => {
    const server = await load(
      config({
        rows: [{ field: "region", sort: { by: "first-seen" } }],
        columns: [{ field: "quarter", sort: { by: "first-seen" }, ensureKeys: ["Q4"] }],
        values: [{ id: "amount", field: "amount", aggregations: ["sum"], percentOf: "row" }],
        filters: [{ field: "region", exclude: [{ kind: "null" }] }],
      }),
    );
    expect(server.warnings.map((warning) => warning.code)).toEqual([
      "unknown-field",
      "unknown-aggregator",
      "unknown-sort-value",
      "unknown-sort-value",
      "unknown-field",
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

  it("fails with the issues of an answer that does not parse, in either round, and rejects when aborted", async () => {
    const broken: ServerPivotSource = { aggregate: async () => ({ groups: [], total: { rowCount: -1, aggregates: [] } }) };
    const options = { signal: new AbortController().signal, lookup: iso4217CurrencyMinorUnitLookup };
    const loaded = await loadServerPivot(broken, CROSS_TAB, options);
    expect(loaded.ok).toBe(false);
    expect(loaded.ok ? [] : loaded.issues.at(0)).toMatch(/^Request 1: total\.rowCount/u);
    const inner = localSource();
    const brokenOverflow: ServerPivotSource = {
      aggregate: async (request, call) =>
        request.columnScope === undefined
          ? inner.aggregate(request, call)
          : { groups: [], total: null, hidden: { rowCount: -2 } },
    };
    const truncated = config({ ...CROSS_TAB_INPUT, maxColumns: 1 });
    const second = await loadServerPivot(brokenOverflow, truncated, options);
    expect(second.ok ? [] : second.issues.at(0)).toMatch(/^Request 7: hidden\.rowCount/u);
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
    expect(result.overflow(null, "amount", "sum")).toEqual({ value: { kind: "empty" }, rowCount: 0 });
  });
});

describe("a server pivot's value filters", () => {
  const FILTERS: PivotConfigInput["valueFilters"] = [
    { value: "amount", aggregator: "sum", operator: "gte", operand: "5" },
    { value: "revenue", aggregator: "sum", operator: "lt", operand: "1000.5", depth: 0 },
    { value: "amount", aggregator: "mode", operator: "gt", operand: "0" },
  ];
  const FILTERED = config({ ...CROSS_TAB_INPUT, valueFilters: FILTERS });

  it("sends them with every request, on the row levels, the deepest unless a level is named", () => {
    const plan = planServerPivot(FILTERED);
    const filters = {
      levels: [{ field: "region" }, { field: "channel" }],
      filters: [
        { depth: 1, measure: "amount", aggregator: "sum", operator: "gte", value: "5" },
        { depth: 0, measure: "revenue", aggregator: "sum", operator: "lt", value: "1000.5" },
      ],
    };
    expect(plan.every((step) => JSON.stringify(step.request.valueFilters) === JSON.stringify(filters))).toBe(true);
    expect(planServerPivot(config({ ...CROSS_TAB_INPUT, rows: [], valueFilters: FILTERS })).at(0)?.request).not.toHaveProperty(
      "valueFilters",
    );
  });

  it("counts the rows the server says they hid, and keeps them in the configuration it applied", async () => {
    const inner = localSource();
    const filtering: ServerPivotSource = {
      aggregate: async (request, options) => {
        const response = await inner.aggregate(request, options);
        return request.totals.grand ? { ...response, hidden: { rowCount: 2 } } : response;
      },
    };
    const server = await load(FILTERED, filtering);
    expect(server.counts).toEqual({ input: 9, filteredOut: 0, hiddenByValueFilter: 2, included: 7 });
    expect(server.config.valueFilters).toHaveLength(3);
    const truncated = config({ ...CROSS_TAB_INPUT, valueFilters: FILTERS, maxColumns: 1 });
    const overflow = planServerPivotOverflow(truncated, server.columns.leaves);
    expect(overflow.every((step) => step.request.valueFilters?.filters.length === 2)).toBe(true);
    expect(planServerPivotOverflow(truncated, [])).toEqual([]);
  });
});

describe("a configuration checked against a table's fields", () => {
  const FIELD_SET = { dimensions: new Set(["region", "quarter", "channel"]), measures: new Set(["amount", "revenue"]) };

  it("leaves out an unknown field, a value that reads no measure, an aggregator the server lacks and what they named", () => {
    const resolved = resolvePivotConfig(
      config({
        rows: [{ field: "nowhere" }, { field: "region" }],
        columns: [{ field: "quarter", sort: { by: "value", value: "amount", aggregator: "median", direction: "asc" } }],
        values: [
          { id: "amount", field: "amount", aggregations: ["sum", "mode"] },
          { id: "channel", field: "channel", aggregations: ["count"] },
          { id: "revenue", field: "revenue", aggregations: ["mode"] },
        ],
        valueFilters: [
          { value: "amount", aggregator: "sum", operator: "gt", operand: "1" },
          { value: "amount", aggregator: "max", operator: "gt", operand: "1" },
        ],
      }),
      FIELD_SET,
    );
    expect(resolved.warnings.map((warning) => warning.message)).toEqual([
      'The value "amount" asks for "mode", which the server does not compute.',
      'The value "channel" reads "channel", which is not a measure field; it is left out.',
      'The value "revenue" asks for "mode", which the server does not compute.',
      'The pivot has no field "nowhere"; it is left out.',
      'The dimension "quarter" sorts by amount.median, which the pivot does not compute; it sorts by key instead.',
      "A value filter on amount.max at row level 0 is ignored: the pivot does not compute that aggregate at that level.",
    ]);
    expect(resolved.config.rows.map((dimension) => dimension.field)).toEqual(["region"]);
    expect(resolved.config.columns.at(0)?.sort).toEqual({ by: "key", direction: "asc", nulls: "last" });
    expect(resolved.config.values).toEqual([expect.objectContaining({ id: "amount", aggregations: ["sum"] })]);
    expect(resolved.config.valueFilters).toHaveLength(1);
  });

  it("is what a load works out, its warnings first", async () => {
    const loaded = await loadServerPivot(localSource(), config({ ...CROSS_TAB_INPUT, rows: [{ field: "nowhere" }] }), {
      signal: new AbortController().signal,
      lookup: iso4217CurrencyMinorUnitLookup,
      fields: FIELD_SET,
    });
    expect(loaded.ok && loaded.value.warnings.map((warning) => warning.code)).toEqual(["unknown-field"]);
    expect(loaded.ok && loaded.value.config.rows).toEqual([]);
  });
});

describe("a server pivot during a render", () => {
  const OPTIONS = { lookup: iso4217CurrencyMinorUnitLookup };
  const TRUNCATED = config({ ...CROSS_TAB_INPUT, maxColumns: 2 });

  it("is read from what the source holds, once it holds every answer of both rounds", async () => {
    const source = cachedSource();
    expect(peekServerPivot(localSource(), CROSS_TAB, OPTIONS)).toBeNull();
    expect(peekServerPivot(source, TRUNCATED, OPTIONS)).toBeNull();
    const loaded = await load(TRUNCATED, source);
    const peeked = peekServerPivot(source, TRUNCATED, OPTIONS);
    expect(peeked?.ok && cellsText(peeked.value)).toEqual(cellsText(loaded));
    expect(peeked?.ok && peeked.value.overflow('["vSouth"]', "amount", "count").rowCount).toBe(1);
    await load(CROSS_TAB, source);
    expect(peekServerPivot(source, CROSS_TAB, OPTIONS)?.ok).toBe(true);
  });

  it("is null when the first round is held but not the overflow, and fails on an answer that does not parse", async () => {
    const source = cachedSource();
    await load(CROSS_TAB, source);
    const partly = config({ ...CROSS_TAB_INPUT, collapsed: { rows: ['["vNorth"]'], columns: [] }, maxColumns: 1 });
    expect(peekServerPivot(source, partly, OPTIONS)).toBeNull();
    const broken: ServerPivotSource = {
      aggregate: async () => ({ groups: [], total: null }),
      peek: () => ({ groups: [], total: { rowCount: -1, aggregates: [] } }),
    };
    const peeked = peekServerPivot(broken, CROSS_TAB, OPTIONS);
    expect(peeked?.ok === false && peeked.issues.at(0)).toMatch(/^Request 1:/u);
    const inner = cachedSource();
    await load(TRUNCATED, inner);
    const brokenOverflow: ServerPivotSource = {
      aggregate: inner.aggregate,
      peek: (request) =>
        request.columnScope === undefined
          ? (inner.peek?.(request) ?? null)
          : { groups: [], total: null, hidden: { rowCount: -1 } },
    };
    const overflowed = peekServerPivot(brokenOverflow, TRUNCATED, OPTIONS);
    expect(overflowed?.ok === false && overflowed.issues.at(0)).toMatch(/^Request 7:/u);
  });

  it("waits, on the server, for every answer of both rounds, one wait per configuration at a time", async () => {
    const source = cachedSource();
    const waiting = preloadServerPivot(source, TRUNCATED, OPTIONS);
    expect(preloadServerPivot(source, TRUNCATED, OPTIONS)).toBe(waiting);
    await waiting;
    expect(source.asked.filter((key) => key.includes("columnScope"))).toHaveLength(3);
    expect(peekServerPivot(source, TRUNCATED, OPTIONS)?.ok).toBe(true);
    expect(preloadServerPivot(source, TRUNCATED, OPTIONS)).toBeNull();
    expect(preloadServerPivot(localSource(), CROSS_TAB, OPTIONS)).toBeNull();
    expect(preloadServerPivot(source, config({ rows: [{ field: "region" }] }), OPTIONS)).toBeNull();
  });

  it("waits for the first round only when the source cannot read it back", async () => {
    const inner = cachedSource();
    const blind: ServerPivotSource = { aggregate: inner.aggregate, preload: inner.preload };
    await preloadServerPivot(blind, TRUNCATED, OPTIONS);
    expect(inner.asked.filter((key) => key.includes("columnScope"))).toEqual([]);
    expect(inner.asked).toHaveLength(planServerPivot(TRUNCATED).length);
  });
});
