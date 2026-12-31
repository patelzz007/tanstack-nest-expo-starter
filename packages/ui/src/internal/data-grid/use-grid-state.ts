"use client";

// One store per grid, and both ways to control it (ADR-0033): a value and change callback per slice, and the whole
// state with `onStateChange`. A slice is resolved by `pickGridSlice` (slice prop, then `state`, then the store), and the
// resolved value is what TanStack receives. Every change goes to the store too, so a grid that stops controlling a
// slice keeps its last value.

import {
  applyStateUpdate,
  type GridChangeSource,
  type GridStateChange,
  pickGridSlice,
  resolveGridState,
} from "@repo/ui-kit-logic";
import * as React from "react";

/** The controlled value of one slice and its change callback. */
export interface GridSlicePair<TValue, TSlice extends string> {
  readonly value?: TValue;
  readonly onChange?: (next: TValue, change: GridStateChange<TSlice>) => void;
}

/** A pair for each slice of `TState`. */
export type GridSlicePairs<TState extends object> = {
  readonly [TSlice in keyof TState & string]?: GridSlicePair<TState[TSlice], TSlice>;
};

/** The options of `useGridState`. */
export interface UseGridStateOptions<TState extends object> {
  /** The slices this grid has, which its active features decide. */
  readonly keys: readonly (keyof TState & string)[];
  /** Where the store starts. */
  readonly initialState: TState;
  /** The whole state, controlled. A slice left out stays with the store. */
  readonly state?: Partial<TState>;
  /** Told of every change, with the whole next state. */
  readonly onStateChange?: (next: TState, change: GridStateChange<keyof TState & string>) => void;
  readonly slices?: GridSlicePairs<TState>;
  /**
   * What other slices must change when one does, in the same update: a new sort order or filter opens the first
   * page, for instance. The follow-up changes reach the store, their slice callbacks and `onStateChange` with the
   * source `"api"`, and every callback sees the state with all of them applied.
   */
  readonly follow?: (slice: keyof TState & string, next: TState) => Partial<TState>;
}

/** The resolved state, and the one way to change it. */
export interface GridStateHandle<TState extends object> {
  readonly state: TState;
  update<TSlice extends keyof TState & string>(
    slice: TSlice,
    updater: TState[TSlice] | ((previous: TState[TSlice]) => TState[TSlice]),
    source: GridChangeSource,
  ): void;
}

/** The grid's state: one store, resolved against the slice pairs and the whole-state pair. */
export function useGridState<TState extends object>(options: UseGridStateOptions<TState>): GridStateHandle<TState> {
  const { keys, initialState, state: whole, onStateChange, slices, follow } = options;
  const [store, setStore] = React.useState<TState>(initialState);
  const controlled = keys.reduce<Partial<TState>>((values: Partial<TState>, key: keyof TState & string): Partial<TState> => {
    const value = slices?.[key]?.value;
    return value === undefined ? values : { ...values, [key]: value };
  }, {});
  const resolved = resolveGridState(keys, store, whole, controlled);

  const update = <TSlice extends keyof TState & string>(
    slice: TSlice,
    updater: TState[TSlice] | ((previous: TState[TSlice]) => TState[TSlice]),
    source: GridChangeSource,
  ): void => {
    const next = applyStateUpdate(updater, pickGridSlice<TState[TSlice]>(controlled[slice], whole?.[slice], store[slice]));
    const change = { slice, source };
    const after: TState = { ...resolved, [slice]: next };
    const followed: Partial<TState> = follow?.(slice, after) ?? {};
    const final: TState = { ...after, ...followed };
    const others = keys.filter((key: keyof TState & string): boolean => key !== slice && followed[key] !== undefined);
    setStore((previous: TState): TState => ({ ...previous, [slice]: next, ...followed }));
    slices?.[slice]?.onChange?.(next, change);
    for (const key of others) slices?.[key]?.onChange?.(final[key], { slice: key, source: "api" });
    onStateChange?.(final, change);
    for (const key of others) onStateChange?.(final, { slice: key, source: "api" });
  };

  return { state: resolved, update };
}
