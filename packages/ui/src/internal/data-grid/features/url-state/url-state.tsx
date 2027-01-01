"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// The grid's query in the address bar as a grid feature (#51, FIL-017, answer 14): sorting, filters, search and page
// are written to the address as they change, read back when the page opens, and followed on Back and Forward. The
// address is the app's: it passes a `GridUrlState` (on TanStack Router, `useGridUrlState` in the app), so `@repo/ui`
// never imports a router. The encoding is the query domain's (`encodeGridQueryParams`): compact, versioned, and only
// the parts that differ from the grid's first state, so the plain page keeps a plain address.
//
// Reading goes through the domain's normaliser against the table's columns: a column the table lacks, an operator a
// column cannot take or a version this code does not know is dropped with a warning, and the grid's own state stays.
// Typing a search replaces the history entry; every other change adds one, so Back steps through them.

import type { GridFieldKind, GridQuery } from "@repo/contracts";
import {
  createGridFieldCatalog,
  decodeGridQueryParams,
  encodeGridQueryParams,
  type GridFieldDefinition,
  type GridFieldOption,
  type GridUrlParams,
  type GridUrlState,
} from "@repo/ui-kit-logic";
import type { Column, RowData } from "@tanstack/react-table";
import * as React from "react";

import { gridColumnLabel } from "../../grid-columns";
import type { GridFeature } from "../../grid-feature";
import type { GridRuntime, GridView } from "../../grid-runtime";
import type { GridTableFeatures } from "../../grid-types";
import type { GridColumnFilterEditor, GridColumnFilterEntry } from "../filtering/filtering";
import { columnFiltersOfFilter } from "./url-filter-split";

/** How the grid uses the address bar. */
export interface UrlStateOptions {
  /** The address bar, from the app's router adapter. */
  readonly state: GridUrlState;
  /** Put before every parameter's name, so two grids can share one address; the same the app gave `gridUrlParamNames`. */
  readonly prefix?: string;
}

/** The kind of field a filter bar control filters. */
function kindOfEditor(editor: GridColumnFilterEditor): GridFieldKind {
  switch (editor.kind) {
    case "text":
      return "text";
    case "select":
      return "enum";
    case "multi-select":
      return "multi";
    case "date-range":
      return "instant";
  }
}

/** The choices of a filter bar control, as the query domain lists them. */
function optionsOfEditor(editor: GridColumnFilterEditor): readonly GridFieldOption[] {
  return editor.kind === "select" || editor.kind === "multi-select" ? editor.options : [];
}

/**
 * The table's columns as the fields an address may name: each column the filter builder or the filter bar declares
 * is filterable with its kind, and every column the table lets a person sort is sortable.
 */
export function gridUrlFieldsOf<TData extends RowData>(view: GridView<TData>): GridFieldDefinition<null>[] {
  const { config } = view.runtime;
  const builder = new Map(Object.entries(config.filterBuilder?.columns ?? {}));
  const bar = new Map(
    (config.filtering?.columns ?? []).map((entry: GridColumnFilterEntry): readonly [string, GridColumnFilterEditor] => [
      entry.id,
      entry.editor,
    ]),
  );
  return view.table.getAllLeafColumns().map((column: Column<GridTableFeatures, TData>): GridFieldDefinition<null> => {
    const declared = builder.get(column.id);
    const editor = bar.get(column.id);
    return {
      id: column.id,
      label: gridColumnLabel(column),
      kind: declared?.kind ?? (editor === undefined ? "text" : kindOfEditor(editor)),
      read: (): null => null,
      filterable: declared !== undefined || editor !== undefined,
      sortable: column.getCanSort(),
      searchable: false,
      options: declared?.options ?? (editor === undefined ? [] : optionsOfEditor(editor)),
    };
  });
}

/** Whether two sets of parameters say the same. */
function sameParams(left: GridUrlParams, right: GridUrlParams): boolean {
  return left.size === right.size && [...left].every(([name, text]): boolean => right.get(name) === text);
}

/** Whether `next` differs from `previous` in the search alone, a change typing makes many times. */
function onlySearchChanged(previous: GridUrlParams, next: GridUrlParams, prefix: string): boolean {
  const names = new Set([...previous.keys(), ...next.keys()]);
  names.delete(`${prefix}q`);
  names.delete(`${prefix}v`);
  return [...names].every((name: string): boolean => previous.get(name) === next.get(name));
}

/** Writes a query read from the address to the grid's slices. */
function applyQuery(runtime: GridRuntime, query: GridQuery): void {
  const { update } = runtime;
  update(
    "sorting",
    query.sorting.map((sort) => ({ id: sort.field, desc: sort.direction === "desc" })),
    "user",
  );
  update("columnFilters", columnFiltersOfFilter(query.filter, runtime.config.filtering?.columns ?? []), "user");
  update("globalFilter", query.search, "user");
  update("pagination", query.pagination, "user");
}

/** Keeps the grid and the address in step. */
function UrlStateSync<TData extends RowData>({
  view,
  options,
  children,
}: {
  readonly view: GridView<TData>;
  readonly options: UrlStateOptions;
  readonly children: React.ReactNode;
}): React.ReactNode {
  const { runtime } = view;
  const { state: address } = options;
  const prefix = options.prefix ?? "";
  // The grid's first query is the default: a part equal to it is not written.
  const [defaults] = React.useState((): GridQuery => runtime.query);
  const params = encodeGridQueryParams(runtime.query, defaults, prefix);
  const key = JSON.stringify([...params]);
  const latest = React.useRef({ view, params });
  React.useEffect((): void => {
    latest.current = { view, params };
  });

  // Reads the address when the grid opens and whenever it changes (Back, Forward, a link), unless it says what the
  // grid shows already.
  React.useEffect((): (() => void) => {
    const read = (next: GridUrlParams): void => {
      const { view: current, params: shown } = latest.current;
      if (sameParams(next, shown)) return;
      const { runtime: live } = current;
      const catalog = createGridFieldCatalog(gridUrlFieldsOf(current), live.warnings);
      applyQuery(live, decodeGridQueryParams(next, catalog, defaults, live.warnings, prefix));
    };
    read(address.read());
    return address.subscribe(read);
  }, [address, defaults, prefix]);

  // Writes what the grid shows when it changes (not when it opens, which is the address's turn): typing a search
  // replaces the entry, anything else adds one. What the address says already is not written again.
  const seen = React.useRef(key);
  React.useEffect((): void => {
    if (seen.current === key) return;
    seen.current = key;
    const { params: shown } = latest.current;
    const before = address.read();
    if (sameParams(before, shown)) return;
    address.write(shown, { replace: onlySearchChanged(before, shown, prefix) });
  }, [key, address, prefix]);

  return children;
}

/** The grid's sorting, filters, search and page in the address bar, followed on Back and Forward (FIL-017). */
export function urlState(options: UrlStateOptions): GridFeature {
  return {
    id: "urlState",
    requires: [],
    tableFeatures: {},
    slots: {
      wrapRoot: (children, view) => (
        <UrlStateSync view={view} options={options}>
          {children}
        </UrlStateSync>
      ),
    },
  };
}
