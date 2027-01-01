import type { GridAnalyticsGroupsResult, GridAnalyticsRequest, GridAnalyticsResult } from "@repo/contracts";
import type { GridAnalyticsPort, GridLoadError, GridResult } from "@repo/ui-kit-logic";
import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { analyticsAnswerRows, useAnalyticsSource } from "../use-analytics-source";

interface Item {
  readonly id: string;
}

/** A grouped request by `field`. */
function request(field: string): GridAnalyticsRequest {
  return {
    kind: "groups",
    match: { filter: null, search: "" },
    levels: [{ field, sort: [] }],
    measures: [],
    rowSorting: [],
    grandTotal: false,
    expansion: { default: "expanded", except: [] },
    pageSizes: [50],
    groupPageSizes: [],
    cursors: [],
  };
}

const ANSWER: GridAnalyticsGroupsResult<Item> = {
  kind: "groups",
  rowCount: 1,
  childCount: 1,
  total: null,
  idField: "id",
  children: { kind: "rows", rows: [{ id: "a" }], nextCursor: null },
};

type Answer = GridResult<GridAnalyticsResult<Item>, GridLoadError>;

/** A port whose loads the test settles, one by one, in order. */
function heldPort(): {
  readonly port: GridAnalyticsPort<Item>;
  readonly settle: (index: number, answer: Answer | Error) => Promise<void>;
} {
  const pending: { resolve(answer: Answer): void; reject(error: Error): void }[] = [];
  return {
    port: {
      analyse: (): Promise<Answer> => new Promise<Answer>((resolve, reject) => void pending.push({ resolve, reject })),
    },
    settle: async (index: number, answer: Answer | Error): Promise<void> => {
      await act(async () => {
        const load = pending.at(index);
        if (answer instanceof Error) load?.reject(answer);
        else load?.resolve(answer);
        await Promise.resolve();
      });
    },
  };
}

describe("analyticsAnswerRows", () => {
  it("holds the records of a grouped answer, and none of a pivot", () => {
    expect(analyticsAnswerRows(ANSWER)).toEqual([{ id: "a" }]);
    expect(analyticsAnswerRows({ kind: "pivot", groups: [], total: null, truncated: null })).toEqual([]);
  });
});

describe("useAnalyticsSource", () => {
  it("holds nothing and loads nothing without a source or a request", () => {
    const { result } = renderHook(() => useAnalyticsSource<Item>(undefined, request("status")));
    expect(result.current).toMatchObject({ answer: null, status: "idle", stale: false });
  });

  it("ignores an answer to a request it no longer asks, whether it came back or failed", async () => {
    const held = heldPort();
    const { result, rerender } = renderHook((asked: GridAnalyticsRequest) => useAnalyticsSource(held.port, asked), {
      initialProps: request("status"),
    });
    expect(result.current.status).toBe("loading");
    rerender(request("owner"));
    await held.settle(0, { ok: true, value: ANSWER });
    expect(result.current.answer).toBeNull();
    rerender(request("done"));
    await held.settle(1, new Error("late"));
    expect(result.current.status).toBe("loading");
    await held.settle(2, { ok: true, value: ANSWER });
    expect(result.current).toMatchObject({ answer: ANSWER, status: "ready" });
  });

  it("ends a load that throws as an error, and keeps the answer before, stale, while the next loads", async () => {
    const held = heldPort();
    const { result, rerender } = renderHook((asked: GridAnalyticsRequest) => useAnalyticsSource(held.port, asked), {
      initialProps: request("status"),
    });
    await held.settle(0, { ok: true, value: ANSWER });
    rerender(request("owner"));
    expect(result.current).toMatchObject({ answer: ANSWER, status: "refreshing", stale: true });
    await held.settle(1, new Error("offline"));
    await waitFor(() => expect(result.current).toMatchObject({ status: "error", error: "", answer: ANSWER }));
  });

  it("asks again when the port says its answer went out of date, and stops listening when unmounted", async () => {
    const listeners = new Set<() => void>();
    let calls = 0;
    const port: GridAnalyticsPort<Item> = {
      analyse: (): Promise<Answer> => {
        calls += 1;
        return Promise.resolve({ ok: true, value: ANSWER });
      },
      subscribe: (notify: () => void): (() => void) => {
        listeners.add(notify);
        return (): void => void listeners.delete(notify);
      },
    };
    const asked = request("status");
    const { result, unmount } = renderHook(() => useAnalyticsSource(port, asked));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    act(() => {
      for (const notify of listeners) notify();
    });
    await waitFor(() => expect(calls).toBe(2));
    unmount();
    expect(listeners.size).toBe(0);
  });
});
