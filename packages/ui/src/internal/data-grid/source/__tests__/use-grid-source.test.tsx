import type { GridPage, GridQuery } from "@repo/contracts";
import {
  gridErr,
  gridOk,
  type GridLoadError,
  type GridQueryPort,
  type GridQuerySnapshot,
  type GridResult,
} from "@repo/ui-kit-logic";
import { act, renderHook } from "@testing-library/react";
import type * as React from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";

import { useGridSource } from "../use-grid-source";

type Answer = GridResult<GridPage<string>, GridLoadError>;

/** A port whose loads wait until the test answers them, newest last. */
function manualPort(): GridQueryPort<string> & {
  readonly calls: {
    readonly query: GridQuery;
    readonly signal: AbortSignal | undefined;
    answer(result: Answer): Promise<void>;
  }[];
} {
  const calls: {
    readonly query: GridQuery;
    readonly signal: AbortSignal | undefined;
    answer(result: Answer): Promise<void>;
  }[] = [];
  return {
    capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
    calls,
    load: (query, options) =>
      new Promise<Answer>((resolve) => {
        calls.push({
          query,
          signal: options.signal,
          answer: async (result: Answer): Promise<void> => {
            await act(async () => {
              resolve(result);
              await Promise.resolve();
            });
          },
        });
      }),
  };
}

const offset = (pageIndex: number): GridQuery => ({
  sorting: [],
  filter: null,
  search: "",
  pagination: { kind: "offset", pageIndex, pageSize: 2 },
  grouping: [],
});
const cursor = (at: string | null, search = ""): GridQuery => ({
  sorting: [],
  filter: null,
  search,
  pagination: { kind: "cursor", cursor: at, pageSize: 2 },
  grouping: [],
});

describe("useGridSource", () => {
  it("holds nothing and loads nothing without a source", () => {
    const { result } = renderHook(() => useGridSource<string>(undefined, offset(0), { accumulate: false }));
    expect(result.current).toMatchObject({ rows: [], status: "idle", total: null, stale: false });
  });

  it("loads, then refreshes a new page, showing the old rows as stale until the new ones come", async () => {
    const port = manualPort();
    const { result, rerender } = renderHook((query: GridQuery) => useGridSource(port, query, { accumulate: false }), {
      initialProps: offset(0),
    });
    expect(result.current.status).toBe("loading");
    await port.calls.at(0)?.answer(gridOk({ rows: ["a", "b"], total: 4, nextCursor: null }));
    expect(result.current).toMatchObject({ rows: ["a", "b"], status: "ready", total: 4, stale: false });
    rerender(offset(1));
    expect(result.current).toMatchObject({ rows: ["a", "b"], status: "refreshing", stale: true });
    await port.calls.at(1)?.answer(gridOk({ rows: ["c", "d"], total: 4, nextCursor: null }));
    expect(result.current).toMatchObject({ rows: ["c", "d"], status: "ready", stale: false });
  });

  it("cancels a superseded load and never shows its late answer", async () => {
    const port = manualPort();
    const { result, rerender } = renderHook((query: GridQuery) => useGridSource(port, query, { accumulate: false }), {
      initialProps: offset(0),
    });
    rerender(offset(1));
    expect(port.calls.at(0)?.signal?.aborted).toBe(true);
    await port.calls.at(1)?.answer(gridOk({ rows: ["new"], total: 1, nextCursor: null }));
    await port.calls.at(0)?.answer(gridOk({ rows: ["old"], total: 1, nextCursor: null }));
    expect(result.current.rows).toEqual(["new"]);
  });

  it("reports a failed load, keeps the rows, and loads again on retry", async () => {
    const port = manualPort();
    const { result } = renderHook(() => useGridSource(port, CURSOR_START, { accumulate: false }));
    await port.calls.at(0)?.answer(gridOk({ rows: ["a"], total: null, nextCursor: "2" }));
    act(() => result.current.retry());
    expect(result.current.status).toBe("refreshing");
    await port.calls.at(1)?.answer(gridErr({ code: "unavailable", message: "Server down" }));
    expect(result.current).toMatchObject({ rows: ["a"], status: "error", error: "Server down", total: null, nextCursor: "2" });
  });

  it("ends a load whose port throws as an error in the grid's words, and ignores a throw after it was cancelled", async () => {
    let fail: (reason: Error) => void = () => undefined;
    const throwing: GridQueryPort<string> = {
      capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
      load: () =>
        new Promise<Answer>((_resolve, reject) => {
          fail = reject;
        }),
    };
    const { result, rerender } = renderHook((query: GridQuery) => useGridSource(throwing, query, { accumulate: false }), {
      initialProps: offset(0),
    });
    const first = fail;
    rerender(offset(1));
    await act(async () => {
      first(new Error("aborted"));
      await Promise.resolve();
    });
    expect(result.current.status).toBe("loading");
    await act(async () => {
      fail(new Error("network down"));
      await Promise.resolve();
    });
    expect(result.current).toMatchObject({ status: "error", error: "" });
  });

  it("appends the next cursor page when accumulating, and starts over when the query changes", async () => {
    const port = manualPort();
    const { result, rerender } = renderHook((query: GridQuery) => useGridSource(port, query, { accumulate: true }), {
      initialProps: CURSOR_START,
    });
    await port.calls.at(0)?.answer(gridOk({ rows: ["a", "b"], total: null, nextCursor: "2" }));
    rerender(cursor("2"));
    expect(result.current).toMatchObject({ status: "refreshing", stale: false });
    await port.calls.at(1)?.answer(gridOk({ rows: ["c"], total: null, nextCursor: null }));
    expect(result.current.rows).toEqual(["a", "b", "c"]);
    rerender(cursor(null, "x"));
    await port.calls.at(2)?.answer(gridOk({ rows: ["x"], total: null, nextCursor: null }));
    expect(result.current.rows).toEqual(["x"]);
    rerender(cursor("9", "x"));
    await port.calls.at(3)?.answer(gridOk({ rows: ["y"], total: null, nextCursor: null }));
    expect(result.current.rows).toEqual(["y"]);
  });

  it("keeps a tree page's nodes, appends them with the next page, and drops them when a page carries none", async () => {
    const port = manualPort();
    const node = { childCount: 1, matched: true };
    const { result, rerender } = renderHook((query: GridQuery) => useGridSource(port, query, { accumulate: true }), {
      initialProps: CURSOR_START,
    });
    expect(result.current.tree).toBeNull();
    await port.calls.at(0)?.answer(gridOk({ rows: ["a"], total: null, nextCursor: "1", tree: [node] }));
    expect(result.current.tree).toEqual([node]);
    rerender(cursor("1"));
    await port.calls.at(1)?.answer(gridOk({ rows: ["b"], total: null, nextCursor: "2", tree: [node] }));
    expect(result.current.tree).toEqual([node, node]);
    rerender(cursor("2"));
    await port.calls.at(2)?.answer(gridOk({ rows: ["c"], total: null, nextCursor: null }));
    expect(result.current.tree).toBeNull();
  });
});

const CURSOR_START = cursor(null);

/** A page of `rows`. */
const pageOf = (rows: readonly string[], total: number | null = rows.length): GridPage<string> => ({
  rows: [...rows],
  total,
  nextCursor: null,
});

describe("useGridSource with a port that peeks", () => {
  it("shows the page the cache holds at once, on the server too, and does not load it", () => {
    const port = {
      ...manualPort(),
      peek: (query: GridQuery) =>
        query.pagination.kind === "offset" && query.pagination.pageIndex === 0 ? pageOf(["a", "b"], 9) : null,
    };
    /** Prints what the read side holds. */
    function Probe(): React.JSX.Element {
      const result = useGridSource(port, offset(0), { accumulate: false });
      return <output>{`${result.status}:${result.rows.join(",")}:${String(result.total)}`}</output>;
    }
    expect(renderToString(<Probe />)).toContain("ready:a,b:9");
    const { result } = renderHook(() => useGridSource(port, offset(0), { accumulate: false }));
    expect(result.current).toMatchObject({ status: "ready", rows: ["a", "b"], total: 9, stale: false, error: null });
    expect(port.calls).toHaveLength(0);
  });

  it("loads what the cache does not hold, and loads even a held page on retry", async () => {
    const port = {
      ...manualPort(),
      peek: (query: GridQuery) => (query.pagination.kind === "offset" && query.pagination.pageIndex === 0 ? pageOf(["a"]) : null),
    };
    const { result, rerender } = renderHook((query: GridQuery) => useGridSource(port, query, { accumulate: false }), {
      initialProps: offset(0),
    });
    rerender(offset(1));
    expect(port.calls).toHaveLength(1);
    await port.calls.at(0)?.answer(gridOk(pageOf(["c"])));
    expect(result.current.rows).toEqual(["c"]);
    rerender(offset(0));
    act(() => result.current.retry());
    expect(port.calls.at(-1)?.query).toEqual(offset(0));
  });

  it("keeps the nodes of a held tree page", () => {
    const tree = [{ childCount: 0, matched: false }];
    const port = { ...manualPort(), peek: (): GridPage<string> => ({ ...pageOf(["a"]), tree }) };
    const { result } = renderHook(() => useGridSource(port, offset(0), { accumulate: false }));
    expect(result.current.tree).toEqual(tree);
  });

  it("does not peek while accumulating pages", () => {
    const port = { ...manualPort(), peek: (): GridPage<string> => pageOf(["held"]) };
    const { result } = renderHook(() => useGridSource(port, cursor(null), { accumulate: true }));
    expect(result.current.status).toBe("loading");
    expect(port.calls).toHaveLength(1);
  });
});

/** A port that can be watched: the test pushes snapshots. */
function watchedPort(peeked: GridPage<string> | null = null): GridQueryPort<string> & {
  readonly followed: GridQuery[];
  readonly refreshed: () => number;
  readonly closed: () => boolean;
  push(snapshot: Partial<GridQuerySnapshot<string>>): void;
} {
  const followed: GridQuery[] = [];
  let listener: ((snapshot: GridQuerySnapshot<string>) => void) | null = null;
  let current: GridQuerySnapshot<string> = {
    status: "loading",
    page: null,
    stale: false,
    refreshing: false,
    error: null,
    updatedAt: null,
  };
  let refreshes = 0;
  let closed = false;
  return {
    capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
    followed,
    refreshed: () => refreshes,
    closed: () => closed,
    push: (snapshot): void => {
      act(() => {
        current = { ...current, ...snapshot };
        listener?.(current);
      });
    },
    load: () => Promise.reject(new Error("a watched port is not loaded")),
    peek: () => peeked,
    watch: (query, next) => {
      followed.push(query);
      listener = next;
      return {
        current: () => current,
        update: (query2: GridQuery): void => {
          followed.push(query2);
        },
        refresh: (): void => {
          refreshes += 1;
        },
        close: (): void => {
          closed = true;
        },
      };
    },
  };
}

describe("useGridSource with a port that watches", () => {
  it("follows the port's snapshots: loading, ready, refreshing, a failure with rows, and a failure without", () => {
    const port = watchedPort();
    const { result, rerender, unmount } = renderHook((query: GridQuery) => useGridSource(port, query, { accumulate: false }), {
      initialProps: offset(0),
    });
    expect(result.current).toMatchObject({ status: "loading", rows: [] });
    expect(port.followed).toEqual([offset(0)]);
    port.push({ status: "ready", page: pageOf(["a", "b"], 4) });
    expect(result.current).toMatchObject({ status: "ready", rows: ["a", "b"], total: 4, stale: false, tree: null });
    const tree = [
      { childCount: 2, matched: true },
      { childCount: 0, matched: true },
    ];
    port.push({ page: { ...pageOf(["a", "b"], 4), tree } });
    expect(result.current.tree).toEqual(tree);
    port.push({ page: pageOf(["a", "b"], 4) });
    port.push({ refreshing: true });
    expect(result.current.status).toBe("refreshing");
    port.push({ refreshing: false, error: { code: "unavailable", message: "down" } });
    expect(result.current).toMatchObject({ status: "error", error: "down", rows: ["a", "b"] });

    // A new query moves the watch; until its page comes, the rows shown are stale.
    rerender(offset(1));
    expect(port.followed).toEqual([offset(0), offset(1)]);
    port.push({ stale: true, error: null });
    expect(result.current).toMatchObject({ status: "refreshing", stale: true, error: null });
    act(() => result.current.retry());
    expect(port.refreshed()).toBe(1);
    port.push({ status: "error", page: null, stale: false, error: { code: "unavailable", message: "gone" } });
    expect(result.current).toMatchObject({ status: "error", error: "gone", rows: [] });
    port.push({ status: "loading", error: null });
    expect(result.current).toMatchObject({ status: "loading", error: null });
    unmount();
    expect(port.closed()).toBe(true);
  });

  it("shows the held page before the watch has started, as the server does", () => {
    const port = watchedPort(pageOf(["held"]));
    /** Prints what the read side holds. */
    function Probe(): React.JSX.Element {
      const result = useGridSource(port, offset(0), { accumulate: false });
      return <output>{`${result.status}:${result.rows.join(",")}`}</output>;
    }
    expect(renderToString(<Probe />)).toContain("ready:held");
    expect(port.followed).toEqual([]);
  });

  it("is loaded, not watched, while accumulating pages", () => {
    const port = { ...watchedPort(), ...manualPort() };
    renderHook(() => useGridSource(port, cursor(null), { accumulate: true }));
    expect(port.followed).toEqual([]);
    expect(port.calls).toHaveLength(1);
  });
});

describe("useGridSource after a held page", () => {
  it("keeps the held page on screen, stale, while a newer query loads, and shows the answer", async () => {
    const port = manualPort();
    const holding: GridQueryPort<string> = {
      ...port,
      peek: (query) =>
        query.pagination.kind === "offset" && query.pagination.pageIndex === 0
          ? { rows: ["a"], total: 2, nextCursor: null }
          : null,
    };
    const { result, rerender } = renderHook((query: GridQuery) => useGridSource(holding, query, { accumulate: false }), {
      initialProps: offset(0),
    });
    expect(result.current).toMatchObject({ rows: ["a"], status: "ready" });
    rerender(offset(1));
    expect(result.current).toMatchObject({ rows: ["a"], status: "refreshing", stale: true, total: 2 });
    await port.calls.at(0)?.answer(gridOk({ rows: ["b"], total: 2, nextCursor: null }));
    expect(result.current).toMatchObject({ rows: ["b"], status: "ready", stale: false });
  });
});

describe("useGridSource keeping a held page", () => {
  /** A port that holds one page, whose total and cursor the test changes. */
  function pagePort(page: GridPage<string>): GridQueryPort<string> {
    return {
      capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
      peek: () => page,
      load: () => new Promise<Answer>(() => undefined),
    };
  }
  const rows = ["a"];

  it("settles when a caller builds an equal query on every render", () => {
    const port = pagePort({ rows, total: 1, nextCursor: null });
    const { result } = renderHook(() => useGridSource(port, offset(0), { accumulate: false }));
    expect(result.current.rows).toBe(rows);
  });

  it("keeps a held page again when its total or its cursor changed", () => {
    const query = offset(0);
    const { result, rerender } = renderHook((port: GridQueryPort<string>) => useGridSource(port, query, { accumulate: false }), {
      initialProps: pagePort({ rows, total: 1, nextCursor: null }),
    });
    rerender(pagePort({ rows, total: 2, nextCursor: null }));
    expect(result.current.total).toBe(2);
    rerender(pagePort({ rows, total: 2, nextCursor: "next" }));
    expect(result.current.nextCursor).toBe("next");
  });
});

describe("useGridSource with a newer port that peeks", () => {
  it("shows the newer port's held page at once", () => {
    /** A port that holds `rows` for every query. */
    const holding = (rows: readonly string[]): GridQueryPort<string> => ({
      ...manualPort(),
      peek: () => ({ rows: [...rows], total: rows.length, nextCursor: null }),
    });
    const { result, rerender } = renderHook(
      (port: GridQueryPort<string>) => useGridSource(port, offset(0), { accumulate: false }),
      { initialProps: holding(["a"]) },
    );
    rerender(holding(["b"]));
    expect(result.current.rows).toEqual(["b"]);
  });
});
