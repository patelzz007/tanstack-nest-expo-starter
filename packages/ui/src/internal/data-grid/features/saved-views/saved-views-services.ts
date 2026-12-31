"use client";

// The browser's defaults for one person's saved views, saved filters and preferences (spec §9, answer 35): the
// `localStorage` store unless the consumer hands its own `GridPreferencesStore` (session storage, a cookie, a remote
// store after #41), the system clock, and ids from the browser's crypto. Each hook makes its service once per grid,
// person and store, so the picker reads the list again only when one of them changes.

import {
  consoleGridWarnings,
  createSavedFiltersService,
  createSavedViewsService,
  type GridClock,
  type GridIdGenerator,
  type GridPreferencesStore,
  type GridWarnings,
  type SavedFiltersService,
  type SavedViewsService,
  systemGridClock,
} from "@repo/ui-kit-logic";
import * as React from "react";

import { createLocalStorageGridPreferencesStore } from "../../adapters/persistence/web-storage-preferences-store";
import {
  type GridPreferencesState,
  useGridPreferences,
  type UseGridPreferencesOptions,
} from "../preferences/use-grid-preferences";

/** The store everything uses when the consumer gives none: `localStorage`, under the old DataTable's prefix. */
const LOCAL_STORE: GridPreferencesStore = createLocalStorageGridPreferencesStore();

/** The hexadecimal digits of a byte, two of them. */
function hex(byte: number): string {
  return byte.toString(16).padStart(2, "0");
}

/**
 * A version 4 UUID from random bytes. `crypto.randomUUID` exists only on secure pages (https or localhost), while
 * `crypto.getRandomValues` exists on every page, so an app served over plain http still gets unique ids.
 */
export function randomGridId(
  random: (bytes: Uint8Array<ArrayBuffer>) => Uint8Array<ArrayBuffer> = (bytes) => crypto.getRandomValues(bytes),
): string {
  const bytes = [...random(new Uint8Array(16))];
  const digits = bytes.map((byte: number, position: number): string => {
    if (position === 6) return hex((byte & 0x0f) | 0x40);
    if (position === 8) return hex((byte & 0x3f) | 0x80);
    return hex(byte);
  });
  const text = digits.join("");
  return `${text.slice(0, 8)}-${text.slice(8, 12)}-${text.slice(12, 16)}-${text.slice(16, 20)}-${text.slice(20)}`;
}

/** Ids for new views and filters, from the browser's crypto. */
export const browserGridIds: GridIdGenerator = { next: (): string => randomGridId() };

/** Whose views or filters, and the ports to keep them with. Everything but the grid has a browser default. */
export interface SavedGridServiceOptions {
  readonly gridId: string;
  /** The signed-in person, once there are users (#41). */
  readonly userId?: string | null;
  /** Where they are kept; `localStorage` by default. Keep each port the same object between renders. */
  readonly store?: GridPreferencesStore;
  readonly clock?: GridClock;
  readonly ids?: GridIdGenerator;
  readonly warnings?: GridWarnings;
}

/** The ports of the options, with the browser's defaults. */
function dependenciesOf(options: {
  readonly store: GridPreferencesStore | undefined;
  readonly clock: GridClock | undefined;
  readonly ids: GridIdGenerator | undefined;
  readonly warnings: GridWarnings | undefined;
}): {
  readonly store: GridPreferencesStore;
  readonly clock: GridClock;
  readonly ids: GridIdGenerator;
  readonly warnings: GridWarnings;
} {
  return {
    store: options.store ?? LOCAL_STORE,
    clock: options.clock ?? systemGridClock,
    ids: options.ids ?? browserGridIds,
    warnings: options.warnings ?? consoleGridWarnings,
  };
}

/** One person's saved-views service on one grid, made again only when the grid, the person or a port changes. */
export function useSavedViewsService(options: SavedGridServiceOptions): SavedViewsService {
  const { gridId, userId = null, store, clock, ids, warnings } = options;
  return React.useMemo(
    (): SavedViewsService => createSavedViewsService(dependenciesOf({ store, clock, ids, warnings }), { gridId, userId }),
    [gridId, userId, store, clock, ids, warnings],
  );
}

/** One person's saved-filters service on one grid, made again only when the grid, the person or a port changes. */
export function useSavedFiltersService(options: SavedGridServiceOptions): SavedFiltersService {
  const { gridId, userId = null, store, clock, ids, warnings } = options;
  return React.useMemo(
    (): SavedFiltersService => createSavedFiltersService(dependenciesOf({ store, clock, ids, warnings }), { gridId, userId }),
    [gridId, userId, store, clock, ids, warnings],
  );
}

/** The options of `useDataTablePreferences`: those of `useGridPreferences`, with the store optional. */
export type UseDataTablePreferencesOptions = Omit<UseGridPreferencesOptions, "store"> & {
  /** Where the preferences are kept; `localStorage` by default. */
  readonly store?: GridPreferencesStore;
};

/** A grid's preferences, kept in `localStorage` unless a store is given, read only after mount (no hydration mismatch). */
export function useDataTablePreferences(options: UseDataTablePreferencesOptions): GridPreferencesState {
  return useGridPreferences({ ...options, store: options.store ?? LOCAL_STORE });
}
