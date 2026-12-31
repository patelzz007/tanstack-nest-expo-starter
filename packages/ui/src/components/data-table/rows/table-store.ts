"use client";

// A row feature's own state for one table, such as which row's side sheet is open or which command is pending. The
// grid's state slices are fixed (ADR-0033), and this state is the feature's alone: it is never saved, controlled or put
// in a URL. Each table gets its own store, found by the table's state store (`table.store`, stable for the table's life
// and shared by the React table a slot's `view` has and the core table a cell's context has), so one feature list can
// serve several grids and a remounted grid starts afresh. Components read it with `useGridTableStore`, so a
// cell, a row wrapper and a toolbar part of one table see the same state.

import * as React from "react";

/** One feature's state for one table. */
export interface GridTableStore<TState> {
  get(): TState;
  /** Replaces the state with `change(previous)` and tells every reader. */
  update(change: (previous: TState) => TState): void;
  subscribe(listener: () => void): () => void;
}

/** A store holding `initial` until it changes. */
function createStore<TState>(initial: TState): GridTableStore<TState> {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    get: (): TState => state,
    update: (change: (previous: TState) => TState): void => {
      state = change(state);
      for (const listener of listeners) listener();
    },
    subscribe: (listener: () => void): (() => void) => {
      listeners.add(listener);
      return (): void => void listeners.delete(listener);
    },
  };
}

/** The stores of one feature: `of(table)` is that table's store, made on first use with `initial()`. */
export function createGridTableStores<TState>(initial: () => TState): { of(table: object): GridTableStore<TState> } {
  const stores = new WeakMap<object, GridTableStore<TState>>();
  return {
    of: (table: object): GridTableStore<TState> => {
      const known = stores.get(table);
      if (known !== undefined) return known;
      const store = createStore(initial());
      stores.set(table, store);
      return store;
    },
  };
}

/** The store's state, re-rendering the component when it changes; the same on the server and on hydration. */
export function useGridTableStore<TState>(store: GridTableStore<TState>): TState {
  return React.useSyncExternalStore(store.subscribe, store.get, store.get);
}
