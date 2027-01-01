"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// The grid's query in the address bar as a grid feature (#51, FIL-017, answer 14): sorting, filters, search and page
// are written to the address as they change, read back when the page opens, and followed on Back and Forward. The
// address is the app's: it passes a `GridUrlState` (on TanStack Router, `useGridUrlState` in the app), so `@repo/ui`
// never imports a router. The encoding is the query domain's (`encodeGridQueryParams`): compact, versioned, and only
// the parts that differ from the grid's own first state, so the plain page keeps a plain address. The address is read
// before the first render (the feature's `initialStateOf`), so the server renders a linked grid and its first load is
// the linked query; after that, Back and Forward are followed.
//
// Reading goes through the domain's normaliser against the table's columns: a column the table lacks, an operator a
// column cannot take or a version this code does not know is dropped with a warning, and the grid's own state stays.
// Typing a search replaces the history entry; every other change adds one, so Back steps through them.

import type { GridFieldKind, GridQuery } from "@repo/contracts";
import {
  createGridFieldCatalog,
  decodeGridQueryParams,
  emptyGridQuery,
  encodeGridQueryParams,
  type GridFieldDefinition,
  type GridFieldOption,
  type GridUrlParams,
  type GridUrlState,
} from "@repo/ui-kit-logic";
import type { Column, RowData } from "@tanstack/react-table";
import * as React from "react";

import { gridColumnLabel } from "../../grid-columns";
import type { GridFeature, GridInitialColumn, GridInitialStateContext } from "../../grid-feature";
import type { GridRuntime, GridView } from "../../grid-runtime";
import { GRID_DEFAULT_PAGE_SIZE, type GridState } from "../../grid-state";
import type { GridFeatureConfig, GridNullOrder, GridTableFeatures } from "../../grid-types";
import { gridQueryOf } from "../../source/grid-query-of";
import type { GridColumnFilterEditor, GridColumnFilterEntry } from "../filtering/filtering";
import { columnFiltersOfFilter } from "./url-filter-split";

/** How the grid uses the address bar. */
export interface UrlStateOptions {
  /** The address bar, from the app's router adapter. */
  readonly state: GridUrlState;
  /** Put before every parameter's name, so two grids can share one address; the same the app gave `gridUrlParamNames`. */
  readonly prefix?: string;
}

/** The kind of field a filter bar control filters: a select's values are text unless it says they are not. */
function kindOfEditor(editor: GridColumnFilterEditor): GridFieldKind {
  switch (editor.kind) {
    case "text":
      return "text";
    case "select":
      return editor.valueType === "boolean" ? "boolean" : editor.valueType === "number" ? "number" : "enum";
    case "multi-select":
      return "multi";
    case "date-range":
      return "instant";
  }
}

/** The choices of a filter bar control, as the query domain lists them; a boolean or number field has none. */
function optionsOfEditor(editor: GridColumnFilterEditor): readonly GridFieldOption[] {
  if (editor.kind === "multi-select") return editor.options;
  return editor.kind === "select" && kindOfEditor(editor) === "enum" ? editor.options : [];
}

/** A column as the address may name it. */
interface UrlColumn {
  readonly id: string;
  readonly label: string;
  readonly sortable: boolean;
}

/**
 * The columns as the fields an address may name: each column the filter builder or the filter bar declares is
 * filterable with its kind, and every column that may be sorted is sortable.
 */
function urlFieldsOf(columns: readonly UrlColumn[], config: Partial<GridFeatureConfig>): GridFieldDefinition<null>[] {
  const builder = new Map(Object.entries(config.filterBuilder?.columns ?? {}));
  const bar = new Map(
    (config.filtering?.columns ?? []).map((entry: GridColumnFilterEntry): readonly [string, GridColumnFilterEditor] => [
      entry.id,
      entry.editor,
    ]),
  );
  return columns.map((column: UrlColumn): GridFieldDefinition<null> => {
    const declared = builder.get(column.id);
    const editor = bar.get(column.id);
    return {
      id: column.id,
      label: column.label,
      kind: declared?.kind ?? (editor === undefined ? "text" : kindOfEditor(editor)),
      read: (): null => null,
      filterable: declared !== undefined || editor !== undefined,
      sortable: column.sortable,
      searchable: false,
      options: declared?.options ?? (editor === undefined ? [] : optionsOfEditor(editor)),
    };
  });
}

/** The table's columns as the fields an address may name. */
export function gridUrlFieldsOf<TData extends RowData>(view: GridView<TData>): GridFieldDefinition<null>[] {
  const columns = view.table.getAllLeafColumns().map((column: Column<GridTableFeatures, TData>): UrlColumn => ({
    id: column.id,
    label: gridColumnLabel(column),
    sortable: column.getCanSort(),
  }));
  return urlFieldsOf(columns, view.runtime.config);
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

/** The slices a query read from the address stands for. */
function slicesOf(
  query: GridQuery,
  config: Partial<GridFeatureConfig>,
): Pick<GridState, "sorting" | "columnFilters" | "globalFilter" | "pagination"> {
  return {
    sorting: query.sorting.map((sort) => ({ id: sort.field, desc: sort.direction === "desc" })),
    columnFilters: columnFiltersOfFilter(query.filter, config.filtering?.columns ?? []),
    globalFilter: query.search,
    pagination: query.pagination,
  };
}

/** Writes a query read from the address to the grid's slices. */
function applyQuery(runtime: GridRuntime, query: GridQuery): void {
  const { update } = runtime;
  const slices = slicesOf(query, runtime.config);
  update("sorting", slices.sorting, "user");
  update("columnFilters", slices.columnFilters, "user");
  update("globalFilter", slices.globalFilter, "user");
  update("pagination", slices.pagination, "user");
}

/** Keeps the grid and the address in step. */
function UrlStateSync<TData extends RowData>({
  view,
  options,
  defaultsOf,
  children,
}: {
  readonly view: GridView<TData>;
  readonly options: UrlStateOptions;
  /** The query of the grid's state before the address was read, when the grid read it on its first render. */
  readonly defaultsOf: () => GridQuery;
  readonly children: React.ReactNode;
}): React.ReactNode {
  const { runtime } = view;
  const { state: address } = options;
  const prefix = options.prefix ?? "";
  // The grid's own first query (before the address) is the default: a part equal to it is not written.
  const [defaults] = React.useState((): GridQuery => defaultsOf());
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
  const prefix = options.prefix ?? "";
  // The first state's query, before the address: kept for the sync, which writes only what differs from it.
  const first: { defaults: GridQuery } = { defaults: emptyGridQuery(GRID_DEFAULT_PAGE_SIZE) };
  return {
    id: "urlState",
    requires: [],
    tableFeatures: {},
    // The address is read before the first render, so the server renders the linked state and the first load is its.
    initialStateOf: (context: GridInitialStateContext): Partial<GridState> => {
      const nullsOf = (columnId: string): GridNullOrder =>
        context.columns.find((column: GridInitialColumn): boolean => column.id === columnId)?.nulls ??
        context.config.sorting?.nulls ??
        "last";
      const defaults = gridQueryOf(context.base, nullsOf, context.warnings);
      first.defaults = defaults;
      const params = options.state.read();
      if (params.size === 0) return {};
      const catalog = createGridFieldCatalog(urlFieldsOf(context.columns, context.config), context.warnings);
      return slicesOf(decodeGridQueryParams(params, catalog, defaults, context.warnings, prefix), context.config);
    },
    slots: {
      wrapRoot: (children, view) => (
        <UrlStateSync view={view} options={options} defaultsOf={(): GridQuery => first.defaults}>
          {children}
        </UrlStateSync>
      ),
    },
  };
}
