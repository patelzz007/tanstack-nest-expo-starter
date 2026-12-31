// Local rows through the filter builder's tree (#51, FIL-012, FIL-013). The filtering feature's row model is TanStack's
// filtered row model followed by the tree, so the tree joins the column filters with AND whichever order the features
// are listed in. The tree is tested by a function the filter builder registers in TanStack's `filterFns` under
// `gridFilterTree`: the registries are merged by name, so it reaches the row model wherever it is listed. Without the
// builder (a tree restored from the address bar on a grid that has none) the tree is not applied to local rows.
//
// The test reads each field the query domain's way (`readGridCell`): the builder declares each column's kind, and a
// condition matches as the server's would, so a local grid and a server grid show the same rows for one filter.

import { type GridFieldKind, planGridQuery } from "@repo/contracts";
import {
  compileGridPredicate,
  createGridFieldCatalog,
  type GridCellInput,
  type GridFieldOption,
  type GridRowMatcher,
  gridWarning,
  type GridWarnings,
} from "@repo/ui-kit-logic";
import {
  type CellData,
  createFilteredRowModel,
  type FilterFn,
  type Row,
  type RowData,
  type RowModel,
  type Table,
} from "@tanstack/react-table";
import { z } from "zod";

import type { GridTableFeatures } from "../../grid-types";
import { filterTreeOf, GRID_FILTER_TREE_ID } from "./filter-tree-slice";

/** The name of the tree's test in TanStack's `filterFns` registry. */
export const GRID_FILTER_TREE_FN = "gridFilterTree";

/** A column a tree's condition may be on: its id and kind, and the choices of an enum or multi-select column. */
export interface FilterTreeField {
  readonly id: string;
  readonly label: string;
  readonly kind: GridFieldKind;
  readonly options: readonly GridFieldOption[];
}

const CellInputSchema = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.date(),
  z.null(),
  z.undefined(),
  z.array(z.union([z.string(), z.number()])),
]);

/** A cell's value as the query domain reads it; anything else reads as empty. */
function cellInputOf(value: CellData): GridCellInput {
  const parsed = CellInputSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** The matcher of one tree over table rows, or `null` when the tree names what the fields do not allow. */
type TreeMatcher<TData extends RowData> = GridRowMatcher<Row<GridTableFeatures, TData>> | null;

/**
 * The test the builder registers: whether a row passes the tree it is given. The tree is planned once and kept while
 * the same tree is asked about, so a row model of many rows plans it once. A tree the fields cannot carry (a column
 * the builder does not list) passes every row, with a warning, rather than emptying the table.
 */
export function createFilterTreeFn<TData extends RowData>(
  fields: readonly FilterTreeField[],
  warnings: GridWarnings,
): FilterFn<GridTableFeatures, TData> {
  const catalog = createGridFieldCatalog(
    fields.map((field: FilterTreeField) => ({
      ...field,
      read: (row: Row<GridTableFeatures, TData>): GridCellInput => cellInputOf(row.getValue(field.id)),
    })),
    warnings,
  );
  let last: { readonly tree: CellData; readonly matcher: TreeMatcher<TData> } | null = null;

  /** The matcher of `value`, planned once per tree. */
  const matcherOf = (value: CellData): TreeMatcher<TData> => {
    const previous = last;
    if (previous !== null && previous.tree === value) return previous.matcher;
    const tree = filterTreeOf([{ id: GRID_FILTER_TREE_ID, value }]);
    const planned =
      tree === null
        ? null
        : planGridQuery(
            { sorting: [], filter: tree, search: "", pagination: { kind: "offset", pageIndex: 0, pageSize: 1 }, grouping: [] },
            catalog.policies,
          );
    const matcher = planned?.ok === true ? compileGridPredicate(planned.plan.where, catalog) : null;
    if (matcher === null) {
      warnings.warn(
        gridWarning(
          "filter-without-column",
          GRID_FILTER_TREE_ID,
          "The filter names a column the builder does not list; it is left out.",
        ),
      );
    }
    last = { tree: value, matcher };
    return matcher;
  };

  return (row: Row<GridTableFeatures, TData>, _columnId: string, value: CellData): boolean => matcherOf(value)?.(row) ?? true;
}

/** `rows` and their sub-rows that pass `keep`, a parent kept with all of its sub-rows; and every row they hold. */
function keptModel<TData extends RowData>(
  rows: readonly Row<GridTableFeatures, TData>[],
  keep: (row: Row<GridTableFeatures, TData>) => boolean,
): RowModel<GridTableFeatures, TData> {
  const kept = rows.filter(keep);
  const flatRows: Row<GridTableFeatures, TData>[] = [];
  const rowsById: Record<string, Row<GridTableFeatures, TData>> = Object.create(null);
  const visit = (row: Row<GridTableFeatures, TData>): void => {
    flatRows.push(row);
    rowsById[row.id] = row;
    row.subRows.forEach(visit);
  };
  kept.forEach(visit);
  return { rows: kept, flatRows, rowsById };
}

/** The last model a row model built, and what it was built from. */
interface Cached<TData extends RowData> {
  readonly model: RowModel<GridTableFeatures, TData>;
  readonly value: CellData;
  readonly result: RowModel<GridTableFeatures, TData>;
}

/**
 * TanStack's filtered row model followed by the filter builder's tree, when the grid holds one and the builder is
 * registered. The result is kept while TanStack's model and the column filters stay the same.
 */
export function createGridFilteredRowModel<TData extends RowData>(): (
  table: Table<GridTableFeatures, TData>,
) => () => RowModel<GridTableFeatures, TData> {
  return (table: Table<GridTableFeatures, TData>): (() => RowModel<GridTableFeatures, TData>) => {
    const base = createFilteredRowModel<GridTableFeatures, TData>()(table);
    let last: Cached<TData> | null = null;
    return (): RowModel<GridTableFeatures, TData> => {
      const model = base();
      const entry = table.atoms.columnFilters?.get().find((filter) => filter.id === GRID_FILTER_TREE_ID);
      const value = entry?.value;
      if (last?.model === model && last.value === value) return last.result;
      const tree = entry === undefined ? null : filterTreeOf([entry]);
      const fns: Readonly<Record<string, FilterFn<GridTableFeatures, TData>>> | undefined = table.options.features.filterFns;
      const test = fns?.[GRID_FILTER_TREE_FN];
      const result =
        tree === null || test === undefined
          ? model
          : keptModel(model.rows, (row) => test(row, GRID_FILTER_TREE_ID, entry?.value));
      last = { model, value, result };
      return result;
    };
  };
}
