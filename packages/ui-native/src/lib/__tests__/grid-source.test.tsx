import type { GridPage, GridQuery } from "@repo/contracts";
import { emptyGridQuery, type GridQueryPort, type GridQuerySnapshot, type GridQueryWatch } from "@repo/ui-kit-logic";
import { act, renderHook } from "@testing-library/react-native";

import { createFakeGridPort, deferred, fakeFailure, fakePage, type FakeResult } from "../../../test/fake-grid-port";
import { gridQueryBaseOf, useGridSource } from "../grid-source";

const FIRST: GridQuery = emptyGridQuery(2);
const SECOND: GridQuery = { ...FIRST, search: "acme" };
const CURSOR_FIRST: GridQuery = { ...FIRST, pagination: { kind: "cursor", cursor: null, pageSize: 2 } };

/** Lets the loads that are ready settle. */
async function flush(): Promise<void> {
  await act(async (): Promise<void> => {
    await Promise.resolve();
  });
}

describe("gridQueryBaseOf", () => {
  it("is the query without its cursor", () => {
    const next: GridQuery = { ...CURSOR_FIRST, pagination: { kind: "cursor", cursor: "c1", pageSize: 2 } };

    expect(gridQueryBaseOf(next)).toBe(gridQueryBaseOf(CURSOR_FIRST));
    expect(gridQueryBaseOf(FIRST)).not.toBe(gridQueryBaseOf(CURSOR_FIRST));
  });
});

describe("useGridSource over load", () => {
  it("loads, then shows the page", async () => {
    const answer = deferred<FakeResult<string>>();
    const port = createFakeGridPort<string>(() => answer.promise);
    const { result } = await renderHook(() => useGridSource(port, FIRST));

    expect(result.current.status).toBe("loading");
    answer.resolve(fakePage(["a", "b"], 5, null));
    await flush();

    expect(result.current).toEqual(
      expect.objectContaining({ rows: ["a", "b"], status: "ready", total: 5, error: null, stale: false }),
    );
  });

  it("shows the newest query's answer, never an older one", async () => {
    const slow = deferred<FakeResult<string>>();
    const port = createFakeGridPort<string>((query) => (query.search === "" ? slow.promise : fakePage(["acme"])));
    const { result, rerender } = await renderHook(({ query }: { readonly query: GridQuery }) => useGridSource(port, query), {
      initialProps: { query: FIRST },
    });

    await rerender({ query: SECOND });
    await flush();
    expect(result.current.rows).toEqual(["acme"]);

    slow.resolve(fakePage(["old"]));
    await flush();
    expect(result.current.rows).toEqual(["acme"]);
  });

  it("keeps the rows when a newer load fails, and says why", async () => {
    const failure = deferred<FakeResult<string>>();
    const port = createFakeGridPort<string>((query) => (query.search === "" ? fakePage(["a"]) : failure.promise));
    const { result, rerender } = await renderHook(({ query }: { readonly query: GridQuery }) => useGridSource(port, query), {
      initialProps: { query: FIRST },
    });
    await flush();

    await rerender({ query: SECOND });
    expect(result.current.status).toBe("refreshing");
    expect(result.current.stale).toBe(true);
    failure.resolve(fakeFailure("Offline"));
    await flush();

    expect(result.current).toEqual(expect.objectContaining({ rows: ["a"], status: "error", error: "Offline" }));
  });

  it("ends a load the port rejects as an error without words, and tries again", async () => {
    let calls = 0;
    const port = createFakeGridPort<string>(() => {
      calls += 1;
      return calls === 1 ? Promise.reject(new Error("boom")) : fakePage(["a"]);
    });
    const { result } = await renderHook(() => useGridSource(port, FIRST));
    await flush();
    expect(result.current).toEqual(expect.objectContaining({ status: "error", error: "" }));

    await act((): void => {
      result.current.retry();
    });
    await flush();
    expect(result.current).toEqual(expect.objectContaining({ status: "ready", rows: ["a"] }));
  });

  it("ignores an answer that comes after it was unmounted, and a rejection of a cancelled load", async () => {
    const held = deferred<FakeResult<string>>();
    const failing = deferred<FakeResult<string>>();
    const port = createFakeGridPort<string>((query) => (query.search === "" ? held.promise : failing.promise));
    const { rerender, unmount } = await renderHook(({ query }: { readonly query: GridQuery }) => useGridSource(port, query), {
      initialProps: { query: FIRST },
    });
    await rerender({ query: SECOND });
    await unmount();

    held.resolve(fakePage(["late"]));
    failing.reject(new Error("cancelled"));
    await flush();

    expect(port.queries).toHaveLength(2);
  });

  it("appends the next cursor page to the rows, and starts again on a new query", async () => {
    const port = createFakeGridPort<string>((query) => {
      const { pagination } = query;
      if (query.search !== "") return fakePage(["x"], 1, null);
      return pagination.kind === "cursor" && pagination.cursor === "c1"
        ? fakePage(["c", "d"], 4, null)
        : fakePage(["a", "b"], 4, "c1");
    });
    const next: GridQuery = { ...CURSOR_FIRST, pagination: { kind: "cursor", cursor: "c1", pageSize: 2 } };
    const { result, rerender } = await renderHook(
      ({ query }: { readonly query: GridQuery }) => useGridSource(port, query, { accumulate: true }),
      { initialProps: { query: CURSOR_FIRST } },
    );
    await flush();
    expect(result.current.nextCursor).toBe("c1");

    await rerender({ query: next });
    await flush();
    expect(result.current.rows).toEqual(["a", "b", "c", "d"]);

    await rerender({ query: { ...CURSOR_FIRST, search: "x" } });
    await flush();
    expect(result.current.rows).toEqual(["x"]);
  });

  it("shows the page a port holds without loading it", async () => {
    const page: GridPage<string> = { rows: ["held"], total: 1, nextCursor: null };
    const loaded = deferred<FakeResult<string>>();
    const port: GridQueryPort<string> = {
      ...createFakeGridPort<string>(() => loaded.promise),
      peek: (query: GridQuery): GridPage<string> | null => (query.search === "" ? { ...page, rows: [...page.rows] } : null),
    };
    const load = jest.spyOn(port, "load");
    const { result, rerender } = await renderHook(({ query }: { readonly query: GridQuery }) => useGridSource(port, query), {
      initialProps: { query: FIRST },
    });
    await flush();

    expect(result.current).toEqual(expect.objectContaining({ rows: ["held"], status: "ready" }));
    expect(load).not.toHaveBeenCalled();

    await rerender({ query: SECOND });
    expect(result.current).toEqual(expect.objectContaining({ rows: ["held"], status: "refreshing", stale: true }));
    loaded.resolve(fakePage(["loaded"]));
    await flush();
    expect(result.current.rows).toEqual(["loaded"]);
  });
});

/** A snapshot of a watched read. */
function snapshot(overrides: Partial<GridQuerySnapshot<string>>): GridQuerySnapshot<string> {
  return { status: "ready", page: null, stale: false, refreshing: false, error: null, updatedAt: null, ...overrides };
}

interface FakeWatch {
  readonly port: GridQueryPort<string>;
  /** Tells the watchers of a new snapshot. */
  readonly push: (next: GridQuerySnapshot<string>) => void;
  readonly updates: GridQuery[];
  readonly refresh: jest.Mock;
  readonly close: jest.Mock;
}

/** A port that can be watched, whose snapshots the test pushes. */
function fakeWatch(peek?: (query: GridQuery) => GridPage<string> | null): FakeWatch {
  let current = snapshot({ status: "loading" });
  let notify: () => void = (): void => undefined;
  const updates: GridQuery[] = [];
  const refresh = jest.fn();
  const close = jest.fn();
  const base = createFakeGridPort<string>(() => fakePage([]));
  const port: GridQueryPort<string> = {
    ...base,
    ...(peek === undefined ? {} : { peek }),
    watch: (query: GridQuery, listener: (next: GridQuerySnapshot<string>) => void): GridQueryWatch<string> => {
      updates.push(query);
      notify = (): void => {
        listener(current);
      };
      return {
        current: (): GridQuerySnapshot<string> => current,
        update: (next: GridQuery): void => {
          updates.push(next);
        },
        refresh,
        close,
      };
    },
  };
  return {
    port,
    push: (next: GridQuerySnapshot<string>): void => {
      current = next;
      notify();
    },
    updates,
    refresh,
    close,
  };
}

describe("useGridSource over watch", () => {
  const PAGE: GridPage<string> = { rows: ["a"], total: 1, nextCursor: null };

  it("follows the snapshots: loading, ready, refreshing, stale, and an error", async () => {
    const watch = fakeWatch();
    const { result, rerender, unmount } = await renderHook(
      ({ query }: { readonly query: GridQuery }) => useGridSource(watch.port, query),
      { initialProps: { query: FIRST } },
    );
    expect(result.current.status).toBe("loading");

    await act((): void => {
      watch.push(snapshot({ page: PAGE }));
    });
    expect(result.current).toEqual(expect.objectContaining({ rows: ["a"], status: "ready", total: 1 }));

    await act((): void => {
      watch.push(snapshot({ page: PAGE, refreshing: true }));
    });
    expect(result.current.status).toBe("refreshing");

    await act((): void => {
      watch.push(snapshot({ page: PAGE, error: { code: "unavailable", message: "Offline" } }));
    });
    expect(result.current).toEqual(expect.objectContaining({ status: "error", error: "Offline" }));

    await rerender({ query: SECOND });
    expect(watch.updates).toEqual([FIRST, SECOND]);
    await act((): void => {
      watch.push(snapshot({ page: PAGE, stale: true }));
    });
    expect(result.current).toEqual(expect.objectContaining({ status: "refreshing", stale: true, error: null }));

    await act((): void => {
      result.current.retry();
    });
    expect(watch.refresh).toHaveBeenCalled();
    await unmount();
    expect(watch.close).toHaveBeenCalled();
  });

  it("settles once the watch follows the new query, even when moving it sends no snapshot", async () => {
    const watch = fakeWatch();
    const { result, rerender } = await renderHook(
      ({ query }: { readonly query: GridQuery }) => useGridSource(watch.port, query),
      { initialProps: { query: FIRST } },
    );
    await act((): void => {
      watch.push(snapshot({ page: PAGE }));
    });
    await rerender({ query: SECOND });
    expect(watch.updates).toEqual([FIRST, SECOND]);
    expect(result.current).toEqual(expect.objectContaining({ status: "ready", stale: false }));
  });

  it("before a page: loading, or the first load's error", async () => {
    const watch = fakeWatch();
    const { result } = await renderHook(() => useGridSource(watch.port, FIRST));

    await act((): void => {
      watch.push(snapshot({ status: "loading" }));
    });
    expect(result.current.status).toBe("loading");

    await act((): void => {
      watch.push(snapshot({ status: "error", error: { code: "unavailable", message: "Down" } }));
    });
    expect(result.current).toEqual(expect.objectContaining({ status: "error", error: "Down", rows: [] }));

    await act((): void => {
      watch.push(snapshot({ status: "error" }));
    });
    expect(result.current.error).toBeNull();
  });

  it("shows what the cache holds before the watch starts, and loading without it", async () => {
    const watch = fakeWatch((query: GridQuery): GridPage<string> | null => (query.search === "" ? PAGE : null));
    const seen: string[] = [];
    await renderHook(
      ({ query }: { readonly query: GridQuery }) => {
        const result = useGridSource(watch.port, query);
        seen.push(`${result.status}:${result.rows.join(",")}`);
        return result;
      },
      { initialProps: { query: FIRST } },
    );
    const unheld: string[] = [];
    await renderHook(() => {
      const result = useGridSource(watch.port, SECOND);
      unheld.push(result.status);
      return result;
    });

    expect(seen.at(0)).toBe("ready:a");
    expect(unheld.at(0)).toBe("loading");
  });
});
