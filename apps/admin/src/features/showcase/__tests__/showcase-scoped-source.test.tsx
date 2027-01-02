// @vitest-environment jsdom
import type { GridFacetRequest, GridFilterGroup, GridPage, GridQuery } from "@repo/contracts";
import type { GridFacetPort, GridQueryPort, GridQuerySnapshot, GridQueryWatch } from "@repo/query";
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import {
  scopeShowcaseFacets,
  scopeShowcaseSource,
  useScopedShowcaseFacets,
  useScopedShowcaseSource,
  withShowcaseScope,
} from "../application/showcase-scoped-source";

interface Row {
  readonly id: string;
}

const STATUS_OPEN: GridFilterGroup = {
  kind: "group",
  combinator: "and",
  children: [{ kind: "condition", field: "status", operator: "eq", value: "open" }],
};

const OWNER_EITHER: GridFilterGroup = {
  kind: "group",
  combinator: "or",
  children: [
    { kind: "condition", field: "owner", operator: "eq", value: "Aina" },
    { kind: "condition", field: "owner", operator: "eq", value: "Wei" },
  ],
};

const QUERY: GridQuery = {
  sorting: [],
  filter: null,
  search: "",
  pagination: { kind: "offset", pageIndex: 0, pageSize: 10 },
  grouping: [],
};

const PAGE: GridPage<Row> = { rows: [{ id: "a" }], total: 1, nextCursor: null };

const SNAPSHOT: GridQuerySnapshot<Row> = {
  status: "ready",
  page: PAGE,
  stale: false,
  refreshing: false,
  error: null,
  updatedAt: 1,
};

/** What a fake port was asked, in order. */
interface Asked {
  readonly calls: string[];
  readonly queries: GridQuery[];
}

/** A read port with every optional method, writing down each call and the query it got. */
function fullPort(asked: Asked): GridQueryPort<Row> {
  const watch: GridQueryWatch<Row> = {
    current: (): GridQuerySnapshot<Row> => SNAPSHOT,
    update: (query: GridQuery): void => {
      asked.calls.push("update");
      asked.queries.push(query);
    },
    refresh: (): void => {
      asked.calls.push("refresh");
    },
    close: (): void => {
      asked.calls.push("close");
    },
  };
  return {
    capabilities: CAPABILITIES,
    load: async (query) => {
      asked.calls.push("load");
      asked.queries.push(query);
      return { ok: true, value: PAGE };
    },
    peek: (query: GridQuery): GridPage<Row> | null => {
      asked.calls.push("peek");
      asked.queries.push(query);
      return PAGE;
    },
    preload: (query: GridQuery): PromiseLike<void> | null => {
      asked.calls.push("preload");
      asked.queries.push(query);
      return null;
    },
    watch: (query: GridQuery): GridQueryWatch<Row> => {
      asked.calls.push("watch");
      asked.queries.push(query);
      return watch;
    },
  };
}

/** A read port with only `load`. */
function bareLoadPort(asked: Asked): GridQueryPort<Row> {
  return {
    capabilities: CAPABILITIES,
    load: async (query) => {
      asked.queries.push(query);
      return { ok: true, value: PAGE };
    },
  };
}

const CAPABILITIES = { sorting: true, filtering: true, search: true, grouping: false, totals: true };

/** What the hooks are rendered with: a scope, or none. */
interface ScopeProps {
  readonly scope: GridFilterGroup | null;
}

const FIRST_PROPS: ScopeProps = { scope: STATUS_OPEN };

const SIGNAL: AbortSignal = new AbortController().signal;

describe("a showcase table that shows part of a dataset", () => {
  it("joins the scope to the table's filter by and, keeping the tree shallow", () => {
    expect(withShowcaseScope(OWNER_EITHER, null)).toBe(OWNER_EITHER);
    expect(withShowcaseScope(null, STATUS_OPEN)).toBe(STATUS_OPEN);
    expect(withShowcaseScope(STATUS_OPEN, STATUS_OPEN)).toEqual({
      kind: "group",
      combinator: "and",
      children: [...STATUS_OPEN.children, ...STATUS_OPEN.children],
    });
    expect(withShowcaseScope(OWNER_EITHER, OWNER_EITHER)).toEqual({
      kind: "group",
      combinator: "and",
      children: [OWNER_EITHER, OWNER_EITHER],
    });
  });

  it("scopes every query the port reads, peeks, preloads and watches", async () => {
    const asked: Asked = { calls: [], queries: [] };
    const scoped = scopeShowcaseSource(fullPort(asked), STATUS_OPEN);
    await scoped.load(QUERY, { signal: SIGNAL });
    expect(scoped.peek?.(QUERY)).toBe(PAGE);
    expect(scoped.preload?.(QUERY)).toBeNull();
    const watch = scoped.watch?.(QUERY, (): void => {});
    expect(watch?.current()).toBe(SNAPSHOT);
    watch?.update({ ...QUERY, search: "audit" });
    watch?.refresh();
    watch?.close();
    expect(asked.calls).toEqual(["load", "peek", "preload", "watch", "update", "refresh", "close"]);
    expect(asked.queries.map((query: GridQuery) => query.filter)).toEqual([
      STATUS_OPEN,
      STATUS_OPEN,
      STATUS_OPEN,
      STATUS_OPEN,
      STATUS_OPEN,
    ]);
    expect(asked.queries.map((query: GridQuery) => query.search)).toEqual(["", "", "", "", "audit"]);
  });

  it("leaves out what the port lacks, and is the port itself without a scope", async () => {
    const asked: Asked = { calls: [], queries: [] };
    const port = bareLoadPort(asked);
    expect(scopeShowcaseSource(port, null)).toBe(port);
    const scoped = scopeShowcaseSource(port, OWNER_EITHER);
    expect(scoped.peek).toBeUndefined();
    expect(scoped.preload).toBeUndefined();
    expect(scoped.watch).toBeUndefined();
    await scoped.load({ ...QUERY, filter: STATUS_OPEN }, { signal: SIGNAL });
    expect(asked.queries.map((query: GridQuery) => query.filter)).toEqual([
      { kind: "group", combinator: "and", children: [OWNER_EITHER, ...STATUS_OPEN.children] },
    ]);
  });

  it("counts values among the scoped matches only", async () => {
    const requests: GridFacetRequest[] = [];
    const port: GridFacetPort = {
      facets: async (request) => {
        requests.push(request);
        return { ok: true, value: { facets: [] } };
      },
    };
    expect(scopeShowcaseFacets(port, null)).toBe(port);
    await scopeShowcaseFacets(port, STATUS_OPEN).facets(
      { match: { filter: null, search: "x" }, fields: ["owner"] },
      { signal: SIGNAL },
    );
    expect(requests).toEqual([{ match: { filter: STATUS_OPEN, search: "x" }, fields: ["owner"] }]);
  });

  it("keeps the same ports while the port and the scope stay the same", () => {
    const asked: Asked = { calls: [], queries: [] };
    const port = bareLoadPort(asked);
    const facets: GridFacetPort = { facets: async () => ({ ok: true, value: { facets: [] } }) };
    const { result, rerender } = renderHook(
      ({ scope }: ScopeProps) => ({
        source: useScopedShowcaseSource(port, scope),
        facets: useScopedShowcaseFacets(facets, scope),
      }),
      { initialProps: FIRST_PROPS },
    );
    const first = result.current;
    rerender({ scope: STATUS_OPEN });
    expect(result.current.source).toBe(first.source);
    expect(result.current.facets).toBe(first.facets);
    rerender({ scope: null });
    expect(result.current.source).toBe(port);
    expect(result.current.facets).toBe(facets);
  });
});
