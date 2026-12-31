"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// Faceting as a grid feature (#51, FIL-010, FIL-011): counts beside the options of the filter bar's select and
// multi-select controls, "Open (12)". Each column's counts leave out that column's own filter (its column filter and
// its conditions in the filter builder's tree), so picking "Open" keeps "Done" countable; every other filter and the
// search narrow them. Local rows are counted here, from the results TanStack's filtering already holds for each row
// and the filter builder's test. A server table asks a `GridFacetPort` (`createGridFacetAdapter` in `@repo/query`):
// one request per change of what is filtered, the one before cancelled, so an older answer never replaces a newer
// one. A server table without a port shows no counts, since it holds one page.

import { GRID_MAX_FACET_FIELDS, type GridFacet, type GridFacetRequest, type GridFacetValue } from "@repo/contracts";
import { type GridFacetPort, gridWarning, type GridWarnings, withoutGridField } from "@repo/ui-kit-logic";
import type { CellData, Column, ColumnFilter, FilterFn, Row, RowData, Table } from "@tanstack/react-table";
import * as React from "react";
import { z } from "zod";

import type { GridFeature } from "../../grid-feature";
import type { GridRuntime, GridView } from "../../grid-runtime";
import type { GridTableFeatures } from "../../grid-types";
import { GRID_FILTER_TREE_FN } from "../filter-builder/filter-tree-rows";
import { filterTreeOf, GRID_FILTER_TREE_ID, isFilterTreeEntry } from "../filter-builder/filter-tree-slice";
import type { GridColumnFilterEntry } from "../filtering/filtering";
import { type GridFacetCounts, type GridFacetCountsByColumn, GridFacetCountsContext } from "./faceting-context";

/** How faceting behaves. */
export interface FacetingOptions {
  /**
   * The columns to count, by id. The filtering feature's select and multi-select columns by default. A server is
   * asked for at most `GRID_MAX_FACET_FIELDS`; the rest are left out with a warning.
   */
  readonly columns?: readonly string[];
  /** Where a server table's counts come from. Without it, a server table shows no counts. */
  readonly port?: GridFacetPort;
}

/** The id TanStack keeps the search's result under in each row's filter results. */
const GLOBAL_FILTER_ID = "__global__";

const CountedValueSchema = z.union([z.string(), z.number(), z.boolean()]);
const CountedListSchema = z.array(CountedValueSchema);

/** The values a cell is counted under, as text: each distinct item of a list once, nothing for an empty cell. */
function countedValuesOf(value: CellData): readonly string[] {
  const list = CountedListSchema.safeParse(value);
  if (list.success) return [...new Set(list.data.map(String))];
  const single = CountedValueSchema.safeParse(value);
  return single.success ? [String(single.data)] : [];
}

/** The columns to count: those given, or the filtering feature's select and multi-select columns. */
function facetColumnsOf(runtime: GridRuntime, options: FacetingOptions): readonly string[] {
  return (
    options.columns ??
    (runtime.config.filtering?.columns ?? [])
      .filter((entry: GridColumnFilterEntry): boolean => entry.editor.kind === "select" || entry.editor.kind === "multi-select")
      .map((entry: GridColumnFilterEntry): string => entry.id)
  );
}

/**
 * Local counts. A row counts for a column when no other column filter, and not the search, failed it (TanStack keeps
 * each filter's result on the row), and when it passes the filter builder's tree without the column's conditions.
 */
function localCounts<TData extends RowData>(
  table: Table<GridTableFeatures, TData>,
  runtime: GridRuntime,
  ids: readonly string[],
): GridFacetCountsByColumn {
  // The filtered row model is what records each row's results; it is built once per change of filter.
  table.getFilteredRowModel();
  const rows = table.getPreFilteredRowModel().rows;
  const { columnFilters, globalFilter } = runtime.state;
  const tree = filterTreeOf(columnFilters);
  const fns: Readonly<Record<string, FilterFn<GridTableFeatures, TData>>> | undefined = table.options.features.filterFns;
  const test = fns?.[GRID_FILTER_TREE_FN];
  const known = new Set(table.getAllLeafColumns().map((column: Column<GridTableFeatures, TData>): string => column.id));
  return new Map(
    ids
      .filter((id: string): boolean => known.has(id))
      .map((id: string): readonly [string, GridFacetCounts] => {
        const others = [
          ...columnFilters
            .filter((filter: ColumnFilter): boolean => filter.id !== id && !isFilterTreeEntry(filter))
            .map((filter: ColumnFilter): string => filter.id),
          ...(globalFilter === "" ? [] : [GLOBAL_FILTER_ID]),
        ];
        const rest = withoutGridField(tree, id);
        const counted = rows.filter(
          (row: Row<GridTableFeatures, TData>): boolean =>
            others.every((other: string): boolean => row.columnFilters[other] !== false) &&
            (rest === null || test === undefined || test(row, GRID_FILTER_TREE_ID, rest)),
        );
        const counts = new Map<string, number>();
        for (const row of counted) {
          for (const value of countedValuesOf(row.getValue(id))) counts.set(value, (counts.get(value) ?? 0) + 1);
        }
        return [id, { counts, total: counted.length }];
      }),
  );
}

/** A server's facet as counts: the empty value is not an option; the total is every row the facet counted. */
function countsOfFacet(facet: GridFacet): GridFacetCounts {
  const listed = facet.values.filter((entry: GridFacetValue): boolean => entry.value !== null);
  return {
    counts: new Map(listed.map((entry: GridFacetValue): readonly [string, number] => [String(entry.value), entry.count])),
    total: facet.values.reduce((sum: number, entry: GridFacetValue): number => sum + entry.count, facet.otherCount),
  };
}

/** The last answer of the port and the request it answered, so counts of an older request are never shown. */
interface Answered {
  readonly key: string;
  readonly counts: GridFacetCountsByColumn;
}

/** The port's counts for `request`, latest wins: a change cancels the request before it. */
function useRemoteCounts(
  port: GridFacetPort | null,
  request: GridFacetRequest | null,
  warnings: GridWarnings,
): GridFacetCountsByColumn | null {
  const key = request === null ? "" : JSON.stringify(request);
  const [answered, setAnswered] = React.useState<Answered | null>(null);
  const asked = React.useRef<GridFacetRequest | null>(request);
  React.useEffect((): void => {
    asked.current = request;
  });
  React.useEffect((): (() => void) | undefined => {
    const current = asked.current;
    if (port === null || current === null) return undefined;
    const controller = new AbortController();
    void port.facets(current, { signal: controller.signal }).then((result): void => {
      if (controller.signal.aborted) return;
      if (!result.ok) {
        warnings.warn(gridWarning("query-invalid", "faceting", `The counts could not be read: ${result.error.message}`));
        return;
      }
      setAnswered({
        key,
        counts: new Map(
          result.value.facets.map((facet: GridFacet): readonly [string, GridFacetCounts] => [facet.field, countsOfFacet(facet)]),
        ),
      });
    });
    return (): void => controller.abort();
  }, [port, key, warnings]);
  return answered?.key === key ? answered.counts : null;
}

/** The request a server is asked: the grid's filter and search, and the columns to count, as many as the wire allows. */
function requestOf(runtime: GridRuntime, ids: readonly string[]): GridFacetRequest | null {
  const fields = ids.slice(0, GRID_MAX_FACET_FIELDS);
  if (fields.length === 0) return null;
  return { match: { filter: runtime.query.filter, search: runtime.query.search }, fields: [...fields] };
}

/** Shares the counts with the filter controls. */
function FacetCountsRoot<TData extends RowData>({
  view,
  options,
  children,
}: {
  readonly view: GridView<TData>;
  readonly options: FacetingOptions;
  readonly children: React.ReactNode;
}): React.JSX.Element {
  const { table, runtime } = view;
  const { warnings } = runtime;
  const ids = facetColumnsOf(runtime, options);
  const port = options.port ?? null;
  const asksServer = port !== null && runtime.data.server;
  const remote = useRemoteCounts(asksServer ? port : null, asksServer ? requestOf(runtime, ids) : null, warnings);
  const dropped = asksServer ? ids.slice(GRID_MAX_FACET_FIELDS).join(", ") : "";
  React.useEffect((): void => {
    if (dropped !== "") {
      warnings.warn(
        gridWarning(
          "invalid-option",
          "faceting",
          `A server counts ${GRID_MAX_FACET_FIELDS} columns at most; ${dropped} are not counted.`,
        ),
      );
    }
  }, [dropped, warnings]);
  const counts = runtime.data.server ? (remote ?? new Map()) : localCounts(table, runtime, ids);
  return <GridFacetCountsContext.Provider value={counts}>{children}</GridFacetCountsContext.Provider>;
}

/**
 * Counts beside the filter controls' options, local or from a facet port (FIL-010, FIL-011). It needs no other
 * feature: without the filtering feature it counts the columns it is given for any control that reads them.
 */
export function faceting(options: FacetingOptions = {}): GridFeature {
  return {
    id: "faceting",
    requires: [],
    tableFeatures: {},
    slots: {
      wrapRoot: (children, view) => (
        <FacetCountsRoot view={view} options={options}>
          {children}
        </FacetCountsRoot>
      ),
    },
  };
}
