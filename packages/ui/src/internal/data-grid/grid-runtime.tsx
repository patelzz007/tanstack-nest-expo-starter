"use client";

// What a grid's parts share that does not depend on the row type (ADR-0030): the resolved state and the one way to
// change it, the active features and their configuration, the data's status, the selection model, the core copy and a
// polite announcer. It travels in a React context, so a cell, a header or a toolbar part reads it without the table's
// row type, which TanStack keeps invariant. The parts that need the typed table get it from a slot's `view`.

import type { GridAnalyticsGroupsRequest, GridAnalyticsGroupsResult, GridQuery } from "@repo/contracts";
import type { GridEventBus, GridCoreEvent, GridIntrospection, GridWarnings } from "@repo/ui-kit-logic";
import type { ReactTable, RowData } from "@tanstack/react-table";
import * as React from "react";

import type { GridSelectionModel } from "./features/selection/selection-model";
import type { GridState } from "./grid-state";
import type { GridFeatureConfig, GridTableFeatures } from "./grid-types";
import type { GridTreeStatus } from "./source/use-tree-source";
import type { GridStateHandle } from "./use-grid-state";

/** Where the rows come from and how far along they are. */
export interface GridDataStatus {
  /** `local` rows are the consumer's array; the others describe a read port's last load. */
  readonly kind: "local" | "loading" | "refreshing" | "ready" | "error";
  /** Why the last load failed, when `kind` is `error`. */
  readonly error: string | null;
  /** How many rows match: the array's filtered length, the server's total, or `null` when the server does not count. */
  readonly total: number | null;
  /** Whether the rows shown belong to an older query than the one asked for. */
  readonly stale: boolean;
  /** Whether the rows are sorted, filtered and paged by the server (`manual*` in TanStack's words). */
  readonly server: boolean;
  /** The cursor of the next page, for cursor pages and infinite loading; `null` on the last page. */
  readonly nextCursor: string | null;
  /** Loads the same query again. */
  retry(): void;
  /** Of tree rows on a server: each row's node, and how far each open parent's children are. */
  readonly tree?: GridTreeStatus;
}

/** The core copy of a grid. Each feature carries its own copy in its options. */
export interface GridLabels {
  readonly empty: string;
  readonly noResults: string;
  readonly loading: string;
  readonly refreshing: string;
  readonly stale: string;
  readonly error: string;
  readonly retry: string;
  /** The accessible name of a column's header menu. */
  readonly columnMenu: (column: string) => string;
}

/** The English core copy. */
export const DEFAULT_GRID_LABELS: GridLabels = {
  empty: "No rows",
  noResults: "No rows match",
  loading: "Loading rows",
  refreshing: "Updating rows",
  stale: "Showing earlier results while the new ones load",
  error: "The rows could not be loaded",
  retry: "Try again",
  columnMenu: (column: string): string => `Options for ${column}`,
};

/** What to say about a failed load: the port's message, or the core copy when it gave none. */
export function gridErrorMessage(data: GridDataStatus, labels: GridLabels): string {
  return data.error === null || data.error.trim() === "" ? labels.error : data.error;
}

/** What every part of one grid shares. */
export interface GridRuntime {
  /** A unique prefix for this grid's element ids. */
  readonly id: string;
  readonly state: GridState;
  readonly update: GridStateHandle<GridState>["update"];
  readonly features: GridIntrospection;
  readonly config: Partial<GridFeatureConfig>;
  readonly events: GridEventBus<GridCoreEvent>;
  readonly warnings: GridWarnings;
  readonly labels: GridLabels;
  readonly data: GridDataStatus;
  readonly selection: GridSelectionModel;
  /** The identity of the rows the current filters and search match; a new one resets the selection. */
  readonly queryKey: string;
  /** The query the grid shows: what a server is asked for, and what a bulk action on every matching row means. */
  readonly query: GridQuery;
  /** Says `message` once through the grid's polite live region. */
  announce(message: string): void;
  /** Scrolls a row into view by id, mounting it first when the body is windowed. */
  reveal(rowId: string): void;
}

/** The grouped view a server answered, as the grid shows it: the request (its levels, outermost first) and the answer. */
export interface GridAnalyticsShown<TData> {
  readonly request: GridAnalyticsGroupsRequest;
  readonly answer: GridAnalyticsGroupsResult<TData>;
}

/** A slot's view of the grid: the typed table and the shared runtime. */
export interface GridView<TData extends RowData> {
  readonly table: ReactTable<GridTableFeatures, TData>;
  readonly runtime: GridRuntime;
  /** The grouped view on screen, when the grid shows a server's analytics (an export writes its groups and totals). */
  readonly analytics?: GridAnalyticsShown<TData>;
}

const GridRuntimeContext = React.createContext<GridRuntime | null>(null);

/** Makes `runtime` available to the parts below. */
export function GridRuntimeProvider({
  runtime,
  children,
}: {
  readonly runtime: GridRuntime;
  readonly children: React.ReactNode;
}): React.JSX.Element {
  return <GridRuntimeContext value={runtime}>{children}</GridRuntimeContext>;
}

/** The runtime of the grid this part is in. A grid part outside a grid is a programming error, so it throws. */
export function useGridRuntime(): GridRuntime {
  const runtime = React.use(GridRuntimeContext);
  if (runtime === null) throw new Error("A data grid part was rendered outside a DataTable.");
  return runtime;
}
