// @vitest-environment jsdom
import type { GridPage, GridQuery } from "@repo/contracts";
import type { GridQueryPort, GridQuerySnapshot, GridQueryWatch } from "@repo/query";
import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { pollShowcaseSource, usePolledShowcaseSource } from "../application/showcase-polled-source";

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

const EVERY_MS = 2000;

/** A watchable read port, writing down each call of its watch. */
function watchedPort(calls: string[]): GridQueryPort<Row> {
  const watch: GridQueryWatch<Row> = {
    current: (): GridQuerySnapshot<Row> => SNAPSHOT,
    update: (): void => {
      calls.push("update");
    },
    refresh: (): void => {
      calls.push("refresh");
    },
    close: (): void => {
      calls.push("close");
    },
  };
  return { capabilities: CAPABILITIES, load: async () => ({ ok: true, value: PAGE }), watch: (): GridQueryWatch<Row> => watch };
}

beforeEach((): void => {
  vi.useFakeTimers();
});

afterEach((): void => {
  vi.useRealTimers();
});

describe("pollShowcaseSource", () => {
  it("reads the watched page again every interval while it is on, and stops once the watch closes", () => {
    const calls: string[] = [];
    let on = true;
    const watch = pollShowcaseSource(watchedPort(calls), EVERY_MS, (): boolean => on).watch?.(QUERY, (): void => undefined);

    vi.advanceTimersByTime(EVERY_MS * 2);
    on = false;
    vi.advanceTimersByTime(EVERY_MS);
    watch?.update(QUERY);
    watch?.refresh();
    expect(watch?.current()).toBe(SNAPSHOT);
    watch?.close();
    on = true;
    vi.advanceTimersByTime(EVERY_MS);

    expect(calls).toEqual(["refresh", "refresh", "update", "refresh", "close"]);
  });

  it("gives back a port that cannot be watched as it is", () => {
    const port: GridQueryPort<Row> = { capabilities: CAPABILITIES, load: async () => ({ ok: true, value: PAGE }) };

    expect(pollShowcaseSource(port, EVERY_MS, (): boolean => true)).toBe(port);
  });
});

describe("usePolledShowcaseSource", () => {
  it("keeps the same port when it is turned off, and skips its reads until it is on again", () => {
    const calls: string[] = [];
    const inner = watchedPort(calls);
    const { result, rerender } = renderHook(({ on }: { readonly on: boolean }) => usePolledShowcaseSource(inner, EVERY_MS, on), {
      initialProps: { on: true },
    });
    const first = result.current;
    const watch = first.watch?.(QUERY, (): void => undefined);

    rerender({ on: false });
    vi.advanceTimersByTime(EVERY_MS);
    rerender({ on: true });
    vi.advanceTimersByTime(EVERY_MS);
    watch?.close();

    expect(result.current).toBe(first);
    expect(calls).toEqual(["refresh", "close"]);
  });
});
