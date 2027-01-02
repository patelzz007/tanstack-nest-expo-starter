import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";

import { type UseGridStateOptions, useGridState } from "../use-grid-state";

interface State {
  readonly page: number;
  readonly search: string;
}

const keys: readonly (keyof State)[] = ["page", "search"];
const initialState: State = { page: 0, search: "" };

/** Renders the hook with `options`, which a test can change with `rerender`. */
function renderState(options: Partial<UseGridStateOptions<State>> = {}) {
  return renderHook((props: Partial<UseGridStateOptions<State>>) => useGridState<State>({ keys, initialState, ...props }), {
    initialProps: options,
  });
}

describe("useGridState", () => {
  it("owns the state when nothing is controlled, and takes values and updaters", () => {
    const { result } = renderState();
    act(() => result.current.update("page", 2, "user"));
    act(() => result.current.update("page", (page: number) => page + 1, "user"));
    expect(result.current.state).toEqual({ page: 3, search: "" });
  });

  it("shows a controlled slice, and tells its callback and the whole-state callback of a change", () => {
    const onPageChange = vi.fn();
    const onStateChange = vi.fn();
    const { result } = renderState({ slices: { page: { value: 5, onChange: onPageChange } }, onStateChange });
    expect(result.current.state.page).toBe(5);
    act(() => result.current.update("page", (page: number) => page + 1, "api"));
    expect(onPageChange).toHaveBeenCalledWith(6, { slice: "page", source: "api" });
    expect(onStateChange).toHaveBeenCalledWith({ page: 6, search: "" }, { slice: "page", source: "api" });
    expect(result.current.state.page).toBe(5);
  });

  it("controls through the whole state when a slice has no pair", () => {
    const onStateChange = vi.fn();
    const { result, rerender } = renderState({ state: { search: "milk" }, onStateChange });
    expect(result.current.state).toEqual({ page: 0, search: "milk" });
    act(() => result.current.update("search", "eggs", "user"));
    expect(onStateChange).toHaveBeenCalledWith({ page: 0, search: "eggs" }, { slice: "search", source: "user" });
    rerender({ state: { search: "eggs" }, onStateChange });
    expect(result.current.state.search).toBe("eggs");
  });

  it("applies the slices a change makes others follow in the same update, telling every callback the final state", () => {
    const onPageChange = vi.fn();
    const onStateChange = vi.fn();
    const follow = (slice: keyof State, next: State): Partial<State> =>
      slice === "search" && next.page !== 0 ? { page: 0 } : {};
    const { result } = renderState({ follow, onStateChange, slices: { page: { onChange: onPageChange } } });
    act(() => result.current.update("page", 3, "user"));
    expect(onPageChange).toHaveBeenCalledTimes(1);
    act(() => result.current.update("search", "milk", "user"));
    expect(result.current.state).toEqual({ page: 0, search: "milk" });
    expect(onPageChange).toHaveBeenLastCalledWith(0, { slice: "page", source: "api" });
    expect(onStateChange).toHaveBeenCalledWith({ page: 0, search: "milk" }, { slice: "search", source: "user" });
    expect(onStateChange).toHaveBeenLastCalledWith({ page: 0, search: "milk" }, { slice: "page", source: "api" });
  });

  it("prefers the slice pair over the whole state", () => {
    const { result } = renderState({ state: { page: 1 }, slices: { page: { value: 9 } } });
    expect(result.current.state.page).toBe(9);
  });

  it("keeps the last value in its own store when a slice stops being controlled", () => {
    const { result, rerender } = renderState({ slices: { page: { value: 4 } } });
    act(() => result.current.update("page", (page: number) => page + 1, "user"));
    rerender({});
    expect(result.current.state.page).toBe(5);
  });
});
