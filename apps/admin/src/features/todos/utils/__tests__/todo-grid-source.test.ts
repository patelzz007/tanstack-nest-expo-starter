import type { GridQuery, Page, Todo } from "@repo/contracts";
import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";

import { page as pageOf, todo } from "../../../../../../../packages/query/test/fixtures";
import { heldTodoPage, type TodoPageState, todoGridSource, useTodoGridSource } from "../todo-grid-source";

const milk = todo(1, { title: "Buy milk" });

/** Any query: the port reads the page of the address, whatever the grid asks. */
const QUERY: GridQuery = {
  sorting: [],
  filter: null,
  search: "",
  pagination: { kind: "offset", pageIndex: 3, pageSize: 50 },
  grouping: [],
};

const READ: Page<Todo> = { data: [milk], meta: { nextCursor: null, limit: 10, total: 21 } };

/** A result of `useTodoPage`. */
function state(changes: Partial<TodoPageState> = {}): TodoPageState {
  return { data: READ, error: null, isPlaceholderData: false, refetch: vi.fn(() => Promise.resolve({})), ...changes };
}

describe("the page the port holds", () => {
  it("is the page that was read, with its count", () => {
    expect(todoGridSource(state()).peek?.(QUERY)).toEqual({ rows: [milk], total: 21, nextCursor: null });
    expect(heldTodoPage(state({ data: pageOf([milk]) }))).toEqual({ rows: [milk], total: null, nextCursor: null });
  });

  it("answers the page it holds when the grid loads it anyway, as on 'Try again'", async () => {
    const source = todoGridSource(state());
    expect(await source.load(QUERY, {})).toEqual({ ok: true, value: { rows: [milk], total: 21, nextCursor: null } });
  });

  it("is the same page, with the same rows, each time it is asked", () => {
    const source = todoGridSource(state());

    expect(source.peek?.(QUERY)).toBe(source.peek?.({ ...QUERY, search: "milk" }));
  });

  it.each([
    { name: "before anything was read", changes: { data: undefined } },
    { name: "while the page asked for is on its way", changes: { isPlaceholderData: true } },
    { name: "after a read failed", changes: { error: new Error("Not for you") } },
  ])("is none $name", ({ changes }) => {
    expect(heldTodoPage(state(changes))).toBeNull();
  });

  it("does not sort, filter, search or count the rows itself", () => {
    expect(todoGridSource(state()).capabilities).toEqual({
      sorting: true,
      filtering: true,
      search: true,
      grouping: false,
      totals: true,
    });
  });
});

describe("a load", () => {
  it.each([
    { name: "none was read", data: undefined, message: "The todos could not be loaded. Not for you." },
    { name: "one was read before", data: READ, message: "This list may be out of date. Not for you." },
  ])("answers why the page could not be read, when $name", async ({ data, message }) => {
    const source = todoGridSource(state({ data, error: new Error("Not for you") }));

    expect(await source.load(QUERY, { signal: new AbortController().signal })).toEqual({
      ok: false,
      error: { code: "unavailable", message },
    });
  });

  it("reads the page again when the grid tries again after a failure, and waits for it", async () => {
    const refetch = vi.fn(() => Promise.resolve({}));
    const source = todoGridSource(state({ error: new Error("Not for you"), refetch }));
    await source.load(QUERY, {});
    const controller = new AbortController();

    const retry = source.load(QUERY, { signal: controller.signal });
    expect(refetch).toHaveBeenCalledOnce();
    controller.abort();

    expect(await retry).toEqual({ ok: false, error: { code: "aborted", message: "" } });
  });

  it("does not answer the failure for a load that was cancelled at once, as React does twice in development", async () => {
    const refetch = vi.fn(() => Promise.resolve({}));
    const source = todoGridSource(state({ error: new Error("Not for you"), refetch }));
    const first = new AbortController();
    const cancelled = source.load(QUERY, { signal: first.signal });
    first.abort();

    expect(await cancelled).toMatchObject({ ok: false, error: { code: "aborted" } });
    expect(await source.load(QUERY, {})).toMatchObject({ ok: false, error: { code: "unavailable" } });
    expect(refetch).not.toHaveBeenCalled();
  });

  it("waits, while the page is on its way, until the grid no longer needs it", async () => {
    const controller = new AbortController();
    const waiting = todoGridSource(state({ isPlaceholderData: true })).load(QUERY, { signal: controller.signal });

    controller.abort();

    expect(await waiting).toMatchObject({ ok: false, error: { code: "aborted" } });
  });
});

describe("the port of a screen", () => {
  it("stays the same while what it reads does", () => {
    const first = state();
    const { result, rerender } = renderHook((page: TodoPageState) => useTodoGridSource(page), { initialProps: first });
    const source = result.current;

    rerender({ ...first });
    expect(result.current).toBe(source);

    rerender({ ...first, isPlaceholderData: true });
    expect(result.current).not.toBe(source);
  });
});
