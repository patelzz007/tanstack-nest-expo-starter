// The filter builder and filter chips as grid features (#51, FIL-012, FIL-013, FIL-015). `filterBuilder()` puts the
// builder's button at the start of the toolbar; it edits the tree the grid keeps in the filtering feature's
// `columnFilters` slice (one reserved entry), so saved views, the address bar and controlled state carry it like any
// other filter. On local rows the filtering feature's row model applies it with the test registered here; on a server
// table `gridQueryOf` sends it. `filterChips()` lists what the grid is filtered by between the toolbar and the table:
// each column filter, each of the tree's conditions and the search, each removable on its own.
//
// Only columns the table has are offered: a column `meta.access` hides is never a field, so the builder neither names
// nor filters it.

import type { GridFieldKind, GridFilterGroup, GridFilterNode } from "@repo/contracts";
import { type GridFieldOption, gridWarning, type GridWarning, type GridWarnings } from "@repo/ui-kit-logic";
import { useDataTableCellFormat } from "@repo/ui/components/data-table-cells/shared/cell-format-context";
import { DataTableFilterBuilder } from "@repo/ui/components/data-table/filter-builder/data-table-filter-builder";
import { DataTableFilterChips } from "@repo/ui/components/data-table/filter-builder/data-table-filter-chips";
import { useViewerTimeZone } from "@repo/ui/components/data-table/filtering/use-viewer-time-zone";
import type { ColumnFilter, RowData } from "@tanstack/react-table";
import * as React from "react";

import { gridColumnLabel } from "../../grid-columns";
import { type GridFeature, localisedGridFeature } from "../../grid-feature";
import type { GridView } from "../../grid-runtime";
import { gridFilterOf } from "../../source/grid-query-of";
import type { GridColumnFilterEditor } from "../filtering/filtering";
import { DEFAULT_FILTER_BUILDER_LABELS, type FilterBuilderLabels } from "./filter-builder-labels";
import { type FilterConditionChip, filterWithoutChip } from "./filter-chips";
import { DEFAULT_FILTER_CHIPS_LABELS, type FilterChipsLabels } from "./filter-chips-labels";
import type { FilterBuilderField } from "./filter-draft";
import { createFilterTreeFn, GRID_FILTER_TREE_FN } from "./filter-tree-rows";
import { filterTreeOf, isFilterTreeEntry, withFilterTree } from "./filter-tree-slice";

/** A column the builder may filter: its kind, and the choices of an enum or multi-select column. */
export interface FilterBuilderColumn {
  readonly kind: GridFieldKind;
  /** The column's name in the builder; the table's own label when left out. */
  readonly label?: string;
  readonly options?: readonly GridFieldOption[];
}

/** How the filter builder behaves. */
export interface FilterBuilderOptions {
  /** The columns a condition may be on, by column id, in the order the builder lists them. */
  readonly columns: Readonly<Record<string, FilterBuilderColumn>>;
  /** The IANA zone day conditions on instants are read in; the filtering feature's, then the viewer's, by default. */
  readonly timeZone?: string;
  readonly labels?: Partial<FilterBuilderLabels>;
}

/** What the filter builder tells the rest of the grid: its columns, so the chips name them as it does, and its words. */
export interface FilterBuilderConfig {
  readonly columns: Readonly<Record<string, FilterBuilderColumn>>;
  readonly timeZone: string | null;
  readonly labels: FilterBuilderLabels;
}

/** How the filter chips behave. */
export interface FilterChipsOptions {
  readonly labels?: Partial<FilterChipsLabels>;
}

/** The filter chips' words, in the language on screen. */
export interface FilterChipsConfig {
  readonly labels: FilterChipsLabels;
}

declare module "../../grid-types" {
  interface GridFeatureConfig {
    readonly filterBuilder?: FilterBuilderConfig;
    readonly filterChips?: FilterChipsConfig;
  }
}

/** The configured columns the table has, as fields named by their label. */
function fieldsOf<TData extends RowData>(
  view: GridView<TData>,
  columns: Readonly<Record<string, FilterBuilderColumn>>,
): FilterBuilderField[] {
  return Object.entries(columns).flatMap(([id, column]: readonly [string, FilterBuilderColumn]): FilterBuilderField[] => {
    const tableColumn = view.table.getColumn(id);
    if (tableColumn === undefined) return [];
    return [{ id, label: column.label ?? gridColumnLabel(tableColumn), kind: column.kind, options: column.options ?? [] }];
  });
}

/** The kind and choices a filtering control's value has, as the chips read it. */
function fieldOfEditor(id: string, label: string, editor: GridColumnFilterEditor): FilterBuilderField {
  switch (editor.kind) {
    case "text":
      return { id, label, kind: "text", options: [] };
    case "select":
    case "multi-select":
      return { id, label, kind: "enum", options: editor.options.map((option) => ({ value: option.value, label: option.label })) };
    case "date-range":
      return { id, label, kind: "instant", options: [] };
  }
}

/** The fields the chips name: the builder's, then the filtering controls' for columns the builder does not list. */
function chipFieldsOf<TData extends RowData>(view: GridView<TData>): FilterBuilderField[] {
  const built = fieldsOf(view, view.runtime.config.filterBuilder?.columns ?? {});
  const named = new Set(built.map((field: FilterBuilderField): string => field.id));
  const controlled = (view.runtime.config.filtering?.columns ?? []).flatMap((entry): FilterBuilderField[] => {
    const column = view.table.getColumn(entry.id);
    if (column === undefined || named.has(entry.id)) return [];
    return [fieldOfEditor(entry.id, entry.editor.label ?? gridColumnLabel(column), entry.editor)];
  });
  return [...built, ...controlled];
}

const SILENT: GridWarnings = { warn: (): void => undefined };

/**
 * The filter the chips show: one part per column filter (as the server is sent it), then the tree. A chip's first
 * index says which part it belongs to.
 */
function chipFilterOf(entries: readonly ColumnFilter[], tree: GridFilterGroup | null): GridFilterGroup | null {
  const parts = entries.flatMap((entry: ColumnFilter): GridFilterNode[] => {
    const sent = gridFilterOf([entry], SILENT);
    const only = sent?.children.length === 1 ? sent.children.at(0) : undefined;
    return sent === null ? [] : [only ?? sent];
  });
  const children = tree === null ? parts : [...parts, tree];
  return children.length === 0 ? null : { kind: "group", combinator: "and", children };
}

/** The row of chips over the grid's column filters, its tree and its search. */
function FilterChipsRow<TData extends RowData>({
  view,
  labels,
}: {
  readonly view: GridView<TData>;
  readonly labels: FilterChipsLabels;
}): React.JSX.Element | null {
  const { state, update, config } = view.runtime;
  const { region } = useDataTableCellFormat();
  const timeZone = useViewerTimeZone(config.filterBuilder?.timeZone ?? config.filtering?.timeZone ?? null);
  const entries = state.columnFilters.filter(
    (entry: ColumnFilter): boolean => !isFilterTreeEntry(entry) && view.table.getColumn(entry.id) !== undefined,
  );
  const tree = filterTreeOf(state.columnFilters);
  const filter = chipFilterOf(entries, tree);

  /** Removes the column filter, or the tree's condition, a chip stands for. */
  const removeCondition = (chip: FilterConditionChip): void => {
    const [part, ...rest] = chip.path;
    const entry = entries.find((_entry: ColumnFilter, index: number): boolean => index === part);
    if (entry !== undefined) {
      update("columnFilters", (previous) => previous.filter((kept: ColumnFilter): boolean => kept.id !== entry.id), "user");
      return;
    }
    const next = filterWithoutChip(tree, { ...chip, path: rest });
    update("columnFilters", (previous) => withFilterTree(previous, next), "user");
  };

  return (
    <DataTableFilterChips
      fields={chipFieldsOf(view)}
      filter={filter}
      search={state.globalFilter}
      locale={region.locale}
      timeZone={timeZone}
      labels={labels}
      onSearchChange={(search: string): void => update("globalFilter", search, "user")}
      onRemoveCondition={removeCondition}
      onClearAll={(): void => {
        update("columnFilters", [], "user");
        update("globalFilter", "", "user");
      }}
    />
  );
}

/** The builder's button over the grid's tree, with a warning for each configured column the table lacks. */
function FilterBuilderControl<TData extends RowData>({
  view,
  options,
  labels,
}: {
  readonly view: GridView<TData>;
  readonly options: FilterBuilderOptions;
  readonly labels: FilterBuilderLabels;
}): React.JSX.Element {
  const { state, update, config, warnings } = view.runtime;
  const timeZone = useViewerTimeZone(options.timeZone ?? config.filtering?.timeZone ?? null);
  const fields = fieldsOf(view, options.columns);
  const missing = Object.keys(options.columns)
    .filter((id: string): boolean => view.table.getColumn(id) === undefined)
    .join("\u0000");
  React.useEffect((): void => {
    for (const id of missing === "" ? [] : missing.split("\u0000")) {
      warnings.warn(
        gridWarning("filter-without-column", id, `The filter builder's column "${id}" is not in the table; it is left out.`),
      );
    }
  }, [missing, warnings]);
  return (
    <DataTableFilterBuilder
      fields={fields}
      filter={filterTreeOf(state.columnFilters)}
      timeZone={timeZone}
      labels={labels}
      onApply={(tree: GridFilterGroup | null): void =>
        update("columnFilters", (previous) => withFilterTree(previous, tree), "user")
      }
    />
  );
}

/** The filter builder: nested AND/OR conditions, typed per column, edited in a dialog and applied as one filter. */
export function filterBuilder(options: FilterBuilderOptions): GridFeature {
  const fields = Object.entries(options.columns).map(([id, column]: readonly [string, FilterBuilderColumn]) => ({
    id,
    label: column.label ?? id,
    kind: column.kind,
    options: column.options ?? [],
  }));
  // The test is built with the feature, before the grid has given its warnings; it says them through the grid's sink.
  const sink: { current: GridWarnings } = { current: SILENT };
  const warnings: GridWarnings = { warn: (warning: GridWarning): void => sink.current.warn(warning) };
  // Made once, outside the build: every language's build shares the test and its warning sink.
  const filterFns = { [GRID_FILTER_TREE_FN]: createFilterTreeFn(fields, warnings) };
  return localisedGridFeature(
    (pack): FilterBuilderLabels => ({ ...(pack?.filterBuilder ?? DEFAULT_FILTER_BUILDER_LABELS), ...options.labels }),
    (labels: FilterBuilderLabels): GridFeature => ({
      id: "filterBuilder",
      requires: ["filtering"],
      tableFeatures: { filterFns },
      config: { filterBuilder: { columns: options.columns, timeZone: options.timeZone ?? null, labels } },
      setup: ({ warnings: grid }): undefined => {
        sink.current = grid;
        return undefined;
      },
      slots: { toolbarStart: (view) => <FilterBuilderControl view={view} options={options} labels={labels} /> },
    }),
  );
}

/** The row of filter chips: what the grid is filtered by, each part removable, with Clear all (FIL-015). */
export function filterChips(options: FilterChipsOptions = {}): GridFeature {
  return localisedGridFeature(
    (pack): FilterChipsLabels => ({ ...(pack?.filterChips ?? DEFAULT_FILTER_CHIPS_LABELS), ...options.labels }),
    (labels: FilterChipsLabels): GridFeature => ({
      id: "filterChips",
      requires: [],
      tableFeatures: {},
      config: { filterChips: { labels } },
      slots: { aboveTable: (view) => <FilterChipsRow view={view} labels={labels} /> },
    }),
  );
}
