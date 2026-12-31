import type { GridPage, GridQuery } from "@repo/contracts";
import { gridErr, gridOk, type GridLoadError, type GridQueryPort, type GridResult } from "@repo/ui-kit-logic";
import { act, renderHook } from "@testing-library/react";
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
});

const CURSOR_START = cursor(null);
