// The expanding feature (spec §5.8 "tree rows", "nested rows", "expandable rows"; Phase 4.2). TanStack's row expanding
// and its expanded row model do the work: the rows' children come from the DataTable's `getSubRows`, and an open row's
// children follow it in the body. This module adds the grid's parts: the toggle and the indent in the first data cell,
// the tree keys (ArrowRight opens, ArrowLeft closes or goes to the parent), each row's place in the tree for assistive
// technology (its level and place, heard after the first cell and kept as data attributes), and "Expand all" / "Collapse all" in the toolbar.

import { DataTableExpandAll } from "@repo/ui/components/data-table/rows/expanding/data-table-expand-all";
import {
  DataTableTreeCell,
  type DataTableTreePosition,
} from "@repo/ui/components/data-table/rows/expanding/data-table-tree-cell";
import { gridCellText, gridRowLabel, type GridRowLabel } from "@repo/ui/components/data-table/rows/row-label";
import {
  type CellContext,
  type CellData,
  createExpandedRowModel,
  flexRender,
  type GroupColumnDef,
  type Row,
  type RowData,
  rowExpandingFeature,
} from "@tanstack/react-table";
import { z } from "zod";

import { type GridFeature, localisedGridFeature } from "../../grid-feature";
import type { GridColumnDef, GridTableFeatures } from "../../grid-types";
import { DEFAULT_EXPANDING_LABELS, type ExpandingLabels } from "./expanding-labels";

/** How the expanding feature behaves. */
export interface ExpandingOptions {
  /**
   * Whether an open row's children count towards the page size, so a page never grows past it; on by default (as in
   * TanStack). Off keeps every child on its parent's page.
   */
  readonly paginateExpandedRows?: boolean;
  /** A row's name in its toggle's name; the first data cell's text by default. */
  readonly rowLabel?: GridRowLabel;
  readonly labels?: Partial<ExpandingLabels>;
}

/** What the expanding feature tells the rest of the grid. */
export interface ExpandingConfig {
  readonly labels: ExpandingLabels;
}

declare module "../../grid-types" {
  interface GridFeatureConfig {
    readonly expanding?: ExpandingConfig;
  }
}

/** A row's place among its siblings. */
interface GridSiblingPlace {
  readonly setSize: number;
  readonly posInSet: number;
}

const GroupColumnShape = z.object({ columns: z.array(z.looseObject({})) });

/** Whether a column definition is a group of columns. */
function isGroupColumn<TData extends RowData>(
  column: GridColumnDef<TData>,
): column is GroupColumnDef<GridTableFeatures, TData, CellData> & { readonly columns: readonly GridColumnDef<TData>[] } {
  return GroupColumnShape.safeParse(column).success;
}

/** The columns with `wrap` applied to the first leaf column, inside its groups. */
function withFirstLeaf<TData extends RowData>(
  columns: readonly GridColumnDef<TData>[],
  wrap: (column: GridColumnDef<TData>) => GridColumnDef<TData>,
): readonly GridColumnDef<TData>[] {
  const [first, ...rest] = columns;
  if (first === undefined) return columns;
  const changed = isGroupColumn(first) ? { ...first, columns: [...withFirstLeaf(first.columns, wrap)] } : wrap(first);
  return [changed, ...rest];
}

// Each body's sibling counts, worked out once per row model rather than once per row.
const positionsByModel = new WeakMap<object, ReadonlyMap<string, GridSiblingPlace>>();

/** Every row's place among its siblings in the displayed tree, walked without recursion. */
function positionsOf<TData extends RowData>(
  rows: readonly Row<GridTableFeatures, TData>[],
): ReadonlyMap<string, GridSiblingPlace> {
  const known = positionsByModel.get(rows);
  if (known !== undefined) return known;
  const positions = new Map<string, GridSiblingPlace>();
  const stack: (readonly Row<GridTableFeatures, TData>[])[] = [rows];
  for (let siblings = stack.pop(); siblings !== undefined; siblings = stack.pop()) {
    for (const [index, row] of siblings.entries()) {
      positions.set(row.id, { setSize: siblings.length, posInSet: index + 1 });
      stack.push(row.subRows);
    }
  }
  positionsByModel.set(rows, positions);
  return positions;
}

/** A row's place in the tree: its level, and its place among its siblings in the sorted and filtered tree. */
export function gridTreePositionOf<TData extends RowData>(row: Row<GridTableFeatures, TData>): DataTableTreePosition {
  const place = positionsOf(row.table.getPreExpandedRowModel().rows).get(row.id) ?? { setSize: 1, posInSet: 1 };
  return { level: row.depth + 1, ...place };
}

/** Tree and nested rows: a toggle and indent in the first data cell, the tree keys, and expand-all in the toolbar. */
export function expanding(options: ExpandingOptions = {}): GridFeature {
  const rowLabel = options.rowLabel ?? gridRowLabel;
  return localisedGridFeature(
    (pack): ExpandingLabels => ({ ...(pack?.expanding ?? DEFAULT_EXPANDING_LABELS), ...options.labels }),
    (labels: ExpandingLabels): GridFeature => ({
      id: "expanding",
      requires: [],
      tableFeatures: { rowExpandingFeature, expandedRowModel: createExpandedRowModel() },
      tableOptions: {
        enableExpanding: true,
        ...(options.paginateExpandedRows === undefined ? {} : { paginateExpandedRows: options.paginateExpandedRows }),
      },
      config: { expanding: { labels } },
      transformColumns: <TData extends RowData>(columns: readonly GridColumnDef<TData>[]): readonly GridColumnDef<TData>[] =>
        withFirstLeaf(columns, (column: GridColumnDef<TData>): GridColumnDef<TData> => {
          const own = column.cell;
          return {
            ...column,
            cell: (context: CellContext<GridTableFeatures, TData, CellData>) => (
              <DataTableTreeCell
                row={context.row}
                labels={labels}
                label={rowLabel(context.row)}
                position={gridTreePositionOf(context.row)}
              >
                {own === undefined ? gridCellText(context.renderValue()) : flexRender(own, context)}
              </DataTableTreeCell>
            ),
          };
        }),
      slots: {
        toolbarStart: (view) => <DataTableExpandAll view={view} labels={labels} />,
        // The tree's place as data, for styling and for a treegrid renderer to turn into `aria-level` and its kin.
        rowAttributes: (row) => {
          const position = gridTreePositionOf(row);
          return {
            data: {
              depth: String(row.depth),
              level: String(position.level),
              posinset: String(position.posInSet),
              setsize: String(position.setSize),
            },
          };
        },
      },
    }),
  );
}
