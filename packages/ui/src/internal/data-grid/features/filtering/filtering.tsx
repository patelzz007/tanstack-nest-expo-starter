// The filtering feature (spec §5.3, Phase 2.1). TanStack's column filtering does the work on local rows, with its own
// filter functions chosen by the value's shape (text contains, a list is "one of", a date range is a span of
// instants); on a server table TanStack does not filter (`manualFiltering`) and the same values reach the wire query
// through `gridQueryOf`. The filter builder's tree rides in the same slice as one reserved entry, and the row model
// applies it after TanStack's column filters (`createGridFilteredRowModel`). The consumer says which columns get a
// control and which editor each uses; the controls sit at the start of the toolbar, and a filtered column's header
// says so.
//
// Why the toolbar and not each header's menu: the select, multi-select and date-range editors are the kit's existing
// toolbar controls, each with its own popup, which a menu cannot hold; the toolbar shows every filter's value at a
// glance with one click to change it; and it stays on screen when a narrow table shows cards without headers.

import { DataTableFilterBar } from "@repo/ui/components/data-table/filtering/data-table-filter-bar";
import { DataTableFilterIndicator } from "@repo/ui/components/data-table/filtering/data-table-filter-indicator";
import {
  type ColumnFilter,
  columnFilteringFeature,
  filterFn_arrHas,
  filterFn_equals,
  filterFn_inDateRange,
  filterFn_includesString,
  type RowData,
} from "@tanstack/react-table";
import type * as React from "react";

import { type GridFeature, localisedGridFeature } from "../../grid-feature";
import type { GridColumnDefaults } from "../../grid-types";
import { createGridFilteredRowModel } from "../filter-builder/filter-tree-rows";
import { filterFn_gridDateRange, gridColumnFilterFn } from "./filter-values";
import { DEFAULT_FILTERING_LABELS, type FilteringLabels } from "./filtering-labels";

/** One choice of a select or multi-select filter. */
export interface GridFilterOption {
  /** The value a row's cell has to match. */
  readonly value: string;
  readonly label: string;
  /** A decorative glyph before the label in the open list. */
  readonly icon?: React.ReactNode;
}

/** What a select filter's column holds: text (the default), numbers or booleans. */
export type GridSelectValueType = "text" | "number" | "boolean";

/** The control a column's filter uses, and the value it keeps. */
export type GridColumnFilterEditor =
  /** A text field: the column contains the text. The value is the text. */
  | { readonly kind: "text"; readonly label?: string }
  /**
   * One choice, or all: the column is that value. The value is a list of one for text (sent as "in"), or the number
   * or boolean itself when `valueType` says the column holds one (sent as "equals", as a boolean or number field
   * needs). The options' values are text either way: `"true"` and `"false"` for a boolean.
   */
  | {
      readonly kind: "select";
      readonly label?: string;
      readonly options: readonly GridFilterOption[];
      readonly valueType?: GridSelectValueType;
    }
  /** Any number of choices: the column is one of them. The value is the list. */
  | { readonly kind: "multi-select"; readonly label?: string; readonly options: readonly GridFilterOption[] }
  /** A range of days, read in the viewer's time zone. The value is `{ from, to }` in epoch milliseconds, `to` excluded. */
  | { readonly kind: "date-range"; readonly label?: string };

/** A column's filter control, by column id. */
export interface GridColumnFilterEntry {
  readonly id: string;
  readonly editor: GridColumnFilterEditor;
}

/** How the filtering feature behaves. */
export interface FilteringOptions {
  /**
   * The columns that get a filter control, by column id, in the order the toolbar shows them. A column left out can
   * still be filtered through the `columnFilters` state.
   */
  readonly columns?: Readonly<Record<string, GridColumnFilterEditor>>;
  /** The IANA zone date ranges are read in; the viewer's own by default (UTC on the server and while hydrating). */
  readonly timeZone?: string;
  /** How long a text filter waits after the last keystroke, in milliseconds; 300 by default. */
  readonly debounceMs?: number;
  readonly labels?: Partial<FilteringLabels>;
}

/** What the filtering feature tells the rest of the grid. */
export interface FilteringConfig {
  readonly columns: readonly GridColumnFilterEntry[];
  readonly timeZone: string | null;
  readonly labels: FilteringLabels;
}

declare module "../../grid-types" {
  interface GridFeatureConfig {
    readonly filtering?: FilteringConfig;
  }
}

/** How long a text filter waits when nobody says. */
export const DEFAULT_FILTER_DEBOUNCE_MS = 300;

/** The column default: the filter function the value's shape asks for. A column's own `filterFn` wins. */
function filterDefaults<TData extends RowData>(): GridColumnDefaults<TData> {
  return { filterFn: gridColumnFilterFn };
}

/** Column filters with text, select, multi-select and date-range controls. */
export function filtering(options: FilteringOptions = {}): GridFeature {
  const columns = Object.entries(options.columns ?? {}).map(
    ([id, editor]: readonly [string, GridColumnFilterEditor]): GridColumnFilterEntry => ({ id, editor }),
  );
  const timeZone = options.timeZone ?? null;
  const debounceMs = Math.max(0, options.debounceMs ?? DEFAULT_FILTER_DEBOUNCE_MS);
  return localisedGridFeature(
    (pack): FilteringLabels => ({ ...(pack?.filtering ?? DEFAULT_FILTERING_LABELS), ...options.labels }),
    (labels: FilteringLabels): GridFeature => ({
      id: "filtering",
      requires: [],
      tableFeatures: {
        columnFilteringFeature,
        filteredRowModel: createGridFilteredRowModel(),
        filterFns: {
          includesString: filterFn_includesString,
          arrHas: filterFn_arrHas,
          equals: filterFn_equals,
          inDateRange: filterFn_inDateRange,
          gridDateRange: filterFn_gridDateRange,
        },
      },
      config: { filtering: { columns, timeZone, labels } },
      columnDefaults: filterDefaults,
      slots: {
        toolbarStart: (view) => (
          <DataTableFilterBar view={view} entries={columns} labels={labels} timeZone={timeZone} debounceMs={debounceMs} />
        ),
        headerEnd: (header, view) => (
          <DataTableFilterIndicator
            filtered={view.runtime.state.columnFilters.some((filter: ColumnFilter): boolean => filter.id === header.column.id)}
            labels={labels}
          />
        ),
      },
    }),
  );
}
