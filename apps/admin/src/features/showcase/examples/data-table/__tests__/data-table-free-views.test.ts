import type { GridFacetRequest, GridFacets, GridFilterNode, GridPage, GridQuery } from "@repo/contracts";
import {
  emptyGridQuery,
  gridErr,
  gridOk,
  type GridFacetPort,
  type GridLoadError,
  type GridQueryPort,
  type GridResult,
} from "@repo/ui-kit-logic";
import { describe, expect, it } from "vite-plus/test";

import { pageInOrder, rowsLeftOut, withoutFacetRows, withoutIds, withoutRows, withRowOrder } from "../data-table-free-views";

interface Row {
  readonly id: string;
}

const PAGE: GridPage<Row> = { rows: [{ id: "a" }, { id: "b" }, { id: "c" }], total: 3, nextCursor: null };
const HIDDEN: GridFilterNode = { kind: "condition", field: "id", operator: "notIn", values: ["x", "y"] };
const STATUS: GridFilterNode = { kind: "condition", field: "status", operator: "in", values: ["active"] };
const QUERY: GridQuery = emptyGridQuery(5);

/** The id of a row. */
function idOf(row: Row): string {
  return row.id;
}

/** A port that records the queries it is asked. */
interface RecordingPort extends GridQueryPort<Row> {
  readonly asked: GridQuery[];
}

/** A port over `PAGE`: it loads the page (or fails when `fails`), and holds it for `peek` when `held`. */
function portOver(held: boolean, fails = false): RecordingPort {
  const asked: GridQuery[] = [];
  return {
    asked,
    capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: false },
    load: (query: GridQuery): Promise<GridResult<GridPage<Row>, GridLoadError>> => {
      asked.push(query);
      return Promise.resolve(fails ? gridErr({ code: "unavailable", message: "Down" }) : gridOk(PAGE));
    },
    peek: (query: GridQuery): GridPage<Row> | null => {
      asked.push(query);
      return held ? PAGE : null;
    },
    preload: (query: GridQuery): PromiseLike<void> | null => {
      asked.push(query);
      return null;
    },
  };
}

/** A port that only loads, as a port without a cache does. */
function loadOnly(): GridQueryPort<Row> {
  return { capabilities: portOver(false).capabilities, load: portOver(false).load };
}

describe("withoutIds", () => {
  it("leaves a query alone when nothing is hidden", () => {
    expect(withoutIds(QUERY, new Set())).toBe(QUERY);
  });

  it("asks for an id not among the hidden ones, beside the query's own filter", () => {
    const hidden = new Set(["x", "y"]);
    expect(withoutIds(QUERY, hidden).filter).toEqual({ kind: "group", combinator: "and", children: [HIDDEN] });
    const anded: GridQuery = { ...QUERY, filter: { kind: "group", combinator: "and", children: [STATUS] } };
    expect(withoutIds(anded, hidden).filter).toEqual({ kind: "group", combinator: "and", children: [STATUS, HIDDEN] });
    const ored: GridQuery = { ...QUERY, filter: { kind: "group", combinator: "or", children: [STATUS] } };
    expect(withoutIds(ored, hidden).filter).toEqual({ kind: "group", combinator: "and", children: [ored.filter, HIDDEN] });
  });
});

describe("withoutRows", () => {
  it("sends every load, peek and preload with the hidden rows left out", async () => {
    const port = portOver(true);
    const view = withoutRows(port, new Set(["x", "y"]));
    expect(view.capabilities).toBe(port.capabilities);
    expect(await view.load(QUERY, {})).toEqual(gridOk(PAGE));
    expect(view.peek?.(QUERY)).toBe(PAGE);
    expect(view.preload?.(QUERY)).toBeNull();
    expect(port.asked.map((query): GridFilterNode | null => query.filter)).toEqual([
      { kind: "group", combinator: "and", children: [HIDDEN] },
      { kind: "group", combinator: "and", children: [HIDDEN] },
      { kind: "group", combinator: "and", children: [HIDDEN] },
    ]);
  });

  it("holds nothing and waits for nothing over a port that only loads", () => {
    const view = withoutRows(loadOnly(), new Set(["x"]));
    expect(view.peek?.(QUERY)).toBeNull();
    expect(view.preload?.(QUERY)).toBeNull();
  });
});

describe("withRowOrder", () => {
  it("puts the rows in the order, the ones it does not name after them", () => {
    expect(pageInOrder(PAGE, ["c", "a"], idOf).rows).toEqual([{ id: "c" }, { id: "a" }, { id: "b" }]);
  });

  it("orders each page it loads or holds, the same held page into the same ordered one", async () => {
    const view = withRowOrder(portOver(true), ["b"], idOf);
    const loaded = await view.load(QUERY, {});
    expect(loaded.ok ? loaded.value.rows : []).toEqual([{ id: "b" }, { id: "a" }, { id: "c" }]);
    const held = view.peek?.(QUERY);
    expect(held?.rows).toEqual([{ id: "b" }, { id: "a" }, { id: "c" }]);
    expect(view.peek?.(QUERY)).toBe(held);
    expect(view.preload?.(QUERY)).toBeNull();
  });

  it("passes a failed load on, and holds nothing over a port that holds nothing", async () => {
    const failing = withRowOrder(portOver(false, true), ["b"], idOf);
    expect(await failing.load(QUERY, {})).toEqual(gridErr({ code: "unavailable", message: "Down" }));
    expect(failing.peek?.(QUERY)).toBeNull();
    const bare = withRowOrder(loadOnly(), ["b"], idOf);
    expect(bare.peek?.(QUERY)).toBeNull();
    expect(bare.preload?.(QUERY)).toBeNull();
  });
});

describe("withoutFacetRows", () => {
  it("counts without the rows hidden when it asks", async () => {
    const asked: GridFacetRequest[] = [];
    const answer: GridFacets = { facets: [] };
    const port: GridFacetPort = {
      facets: (request: GridFacetRequest): Promise<GridResult<GridFacets, GridLoadError>> => {
        asked.push(request);
        return Promise.resolve(gridOk(answer));
      },
    };
    const hidden = rowsLeftOut(new Set(["x", "y"]));
    const view = withoutFacetRows(port, hidden.read);
    const request: GridFacetRequest = { match: { filter: null, search: "" }, fields: ["status"] };
    expect(await view.facets(request, {})).toEqual(gridOk(answer));
    hidden.write(new Set());
    await view.facets(request, {});
    expect(asked.map((entry): GridFilterNode | null => entry.match.filter)).toEqual([
      { kind: "group", combinator: "and", children: [HIDDEN] },
      null,
    ]);
  });
});
