// @vitest-environment jsdom
import type { GridPage, GridQuery, GridSort } from "@repo/contracts";
import type { GridQueryPort, GridQuerySnapshot, GridQueryWatch } from "@repo/query";
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import {
  orderedByDefault,
  orderShowcaseSource,
  rankedFirst,
  rankedWith,
  useOrderedShowcaseSource,
} from "../application/showcase-ordered-source";

interface Row {
  readonly id: string;
}

const CAPABILITIES: GridQueryPort<Row>["capabilities"] = {
  sorting: true,
  filtering: true,
  search: true,
  grouping: false,
  totals: true,
};

const BY_NAME_DOWN: GridSort = { field: "name", direction: "desc", nulls: "last" };
const BY_SIZE: GridSort = { field: "size", direction: "asc", nulls: "last" };

const QUERY: GridQuery = {
  sorting: [BY_NAME_DOWN],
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

/** A read port with every optional method, writing down each call and the sort it got. */
function fullPort(calls: string[], sorts: (readonly GridSort[])[]): GridQueryPort<Row> {
  const watch: GridQueryWatch<Row> = {
    current: (): GridQuerySnapshot<Row> => SNAPSHOT,
    update: (query: GridQuery): void => {
      calls.push("update");
      sorts.push(query.sorting);
    },
    refresh: (): void => {
      calls.push("refresh");
    },
    close: (): void => {
      calls.push("close");
    },
  };
  return {
    capabilities: CAPABILITIES,
    load: async (query) => {
      sorts.push(query.sorting);
      return { ok: true, value: PAGE };
    },
    peek: (query: GridQuery): GridPage<Row> | null => {
      sorts.push(query.sorting);
      return PAGE;
    },
    preload: (query: GridQuery): PromiseLike<void> | null => {
      sorts.push(query.sorting);
      return null;
    },
    watch: (query: GridQuery): GridQueryWatch<Row> => {
      sorts.push(query.sorting);
      return watch;
    },
  };
}

describe("rankedFirst", () => {
  it("leads with the rank, rising, whichever way the table sorts, and drops the table's own sort on the rank", () => {
    const order = rankedFirst("folderRank");
    const rank: GridSort = { field: "folderRank", direction: "asc", nulls: "last" };

    expect(order([BY_NAME_DOWN])).toEqual([rank, BY_NAME_DOWN]);
    expect(order([{ ...rank, direction: "desc" }, BY_SIZE])).toEqual([rank, BY_SIZE]);
    expect(order([])).toEqual([rank]);
  });
});

describe("rankedWith", () => {
  it("puts the rank before its field, the same way round, and leaves any other sort as it is", () => {
    const order = rankedWith("name", "folderRank");

    expect(order([BY_NAME_DOWN, BY_SIZE])).toEqual([
      { field: "folderRank", direction: "desc", nulls: "last" },
      BY_NAME_DOWN,
      BY_SIZE,
    ]);
    expect(order([BY_SIZE])).toEqual([BY_SIZE]);
  });
});

describe("orderedByDefault", () => {
  it("sorts by its field when the table asks for no sort, and leaves any sort it asks for", () => {
    const order = orderedByDefault("position");

    expect(order([])).toEqual([{ field: "position", direction: "asc", nulls: "last" }]);
    expect(order([BY_SIZE])).toEqual([BY_SIZE]);
  });
});

describe("orderShowcaseSource", () => {
  it("orders the sort of every query it loads, peeks, preloads and watches, and of every move of a watch", async () => {
    const calls: string[] = [];
    const sorts: (readonly GridSort[])[] = [];
    const port = orderShowcaseSource(fullPort(calls, sorts), rankedFirst("folderRank"));
    const ranked = [{ field: "folderRank", direction: "asc", nulls: "last" }, BY_NAME_DOWN];

    expect((await port.load(QUERY, {})).ok).toBe(true);
    expect(port.peek?.(QUERY)).toBe(PAGE);
    expect(port.preload?.(QUERY)).toBeNull();
    const watch = port.watch?.(QUERY, (): void => undefined);
    watch?.update(QUERY);
    watch?.refresh();
    expect(watch?.current()).toBe(SNAPSHOT);
    watch?.close();

    expect(sorts).toEqual([ranked, ranked, ranked, ranked, ranked]);
    expect(calls).toEqual(["update", "refresh", "close"]);
  });

  it("leaves out a peek, preload or watch the port lacks", () => {
    const port = orderShowcaseSource<Row>(
      { capabilities: CAPABILITIES, load: async () => ({ ok: true, value: PAGE }) },
      rankedFirst("folderRank"),
    );

    expect([port.peek, port.preload, port.watch]).toEqual([undefined, undefined, undefined]);
  });
});

describe("useOrderedShowcaseSource", () => {
  it("keeps the same port while the port and the order are the same", () => {
    const order = rankedFirst("folderRank");
    const inner = fullPort([], []);
    const { result, rerender } = renderHook(() => useOrderedShowcaseSource(inner, order));
    const first = result.current;

    rerender();

    expect(result.current).toBe(first);
  });
});
