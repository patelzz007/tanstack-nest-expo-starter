"use client";

// ============================================
// data-table-cells/shared/use-cell-clock.ts — one shared "now" for relative dates
// ============================================
// The server and the hydrating client have no common "now", so both see `null` and a relative date shows its absolute
// time; after hydration every mounted cell reads one shared clock that ticks every RELATIVE_CELL_REFRESH_MS. One
// interval serves every cell, and it stops when the last one unmounts.

import * as React from "react";

/** How often a relative date re-reads the clock. */
export const RELATIVE_CELL_REFRESH_MS = 30_000;

let snapshot: number | null = null;
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();

/** The clock's current reading, taken once per tick. */
function readClock(): number {
  snapshot ??= Date.now();
  return snapshot;
}

/** Reads the clock again and tells every subscriber. */
function tick(): void {
  snapshot = Date.now();
  for (const listener of listeners) {
    listener();
  }
}

/** Subscribes one cell; the interval starts with the first and stops with the last. */
function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  timer ??= setInterval(tick, RELATIVE_CELL_REFRESH_MS);
  return (): void => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      clearInterval(timer);
      timer = undefined;
      snapshot = null;
    }
  };
}

/** No clock during a server render or hydration. */
function readServerClock(): null {
  return null;
}

/** The current instant once hydrated (refreshed every {@link RELATIVE_CELL_REFRESH_MS}), `null` before. */
export function useCellClock(): number | null {
  return React.useSyncExternalStore(subscribe, readClock, readServerClock);
}
