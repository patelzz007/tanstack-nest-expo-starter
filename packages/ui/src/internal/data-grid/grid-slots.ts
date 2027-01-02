// The parts a feature adds to the rendered table (ADR-0032: "slots"). Each slot is a generic function, so one feature
// works for every row type: the renderer calls it with its own typed table. A feature with no slot renders nothing.

import type { Header, Row, RowData, Table } from "@tanstack/react-table";
import type * as React from "react";

import type { GridView } from "./grid-runtime";
import type { GridColumnDef, GridTableFeatures } from "./grid-types";

/** Renders something for the whole grid. */
export type GridViewSlot = <TData extends RowData>(view: GridView<TData>) => React.ReactNode;

/** Columns a feature adds before or after the consumer's, built once per grid. */
export type GridColumnsSlot = <TData extends RowData>() => readonly GridColumnDef<TData>[];

/** Renders something inside a header cell, after its label. */
export type GridHeaderSlot = <TData extends RowData>(
  header: Header<GridTableFeatures, TData>,
  view: GridView<TData>,
) => React.ReactNode;

/** Renders something below a row, as a row of its own that spans every column. */
export type GridRowSlot = <TData extends RowData>(row: Row<GridTableFeatures, TData>, view: GridView<TData>) => React.ReactNode;

/** Data attributes, classes and inline style a feature puts on a body row. */
export interface GridRowAttributes {
  readonly className?: string;
  readonly data?: Readonly<Record<string, string>>;
  readonly style?: React.CSSProperties;
}

/** The attributes a feature gives one body row. */
export type GridRowAttributesSlot = <TData extends RowData>(
  row: Row<GridTableFeatures, TData>,
  view: GridView<TData>,
) => GridRowAttributes;

/**
 * Wraps a body row's `<tr>` element, such as in a context-menu trigger or a sortable item. The wrapper must render that
 * element itself (Base UI's `render` prop, or a component that adds a ref and a style), never another element around it.
 */
export type GridRowWrapSlot = <TData extends RowData>(
  element: React.ReactElement,
  row: Row<GridTableFeatures, TData>,
  view: GridView<TData>,
) => React.ReactElement;

/** Wraps the rendered table, such as in a drag-and-drop context. */
export type GridWrapSlot = <TData extends RowData>(children: React.ReactNode, view: GridView<TData>) => React.ReactNode;

/** What a feature says about a header cell: its sort state for assistive technology, and classes. */
export interface GridHeaderAttributes {
  readonly ariaSort?: "ascending" | "descending" | "none" | "other";
  readonly className?: string;
}

/** The attributes a feature gives one header cell. */
export type GridHeaderAttributesSlot = <TData extends RowData>(
  header: Header<GridTableFeatures, TData>,
  view: GridView<TData>,
) => GridHeaderAttributes;

/** Wraps a header's label, such as in the button that sorts the column. */
export type GridHeaderLabelSlot = <TData extends RowData>(
  label: React.ReactNode,
  header: Header<GridTableFeatures, TData>,
  view: GridView<TData>,
) => React.ReactNode;

/**
 * Rows a windowed body must keep mounted wherever the viewport scrolls (ADR-0048), such as the row being dragged, and
 * how to hear that they changed. Read per table, so every view of one table agrees.
 */
export interface GridKeepMountedSlot {
  readonly rowIds: <TData extends RowData>(table: Table<GridTableFeatures, TData>) => readonly string[];
  readonly subscribe: <TData extends RowData>(table: Table<GridTableFeatures, TData>, listener: () => void) => () => void;
}

/** Everything a feature may render. */
export interface GridSlots {
  readonly toolbarStart?: GridViewSlot;
  readonly toolbarEnd?: GridViewSlot;
  /** Between the toolbar and the table, such as the bulk-action bar. */
  readonly aboveTable?: GridViewSlot;
  /** Below the table, such as the pager. */
  readonly footer?: GridViewSlot;
  /** Outside the table's box, such as a dialog or a side sheet. */
  readonly overlay?: GridViewSlot;
  readonly leadingColumns?: GridColumnsSlot;
  readonly trailingColumns?: GridColumnsSlot;
  /** Marks after a header's label that are part of the header's name, such as a filtered column's "filtered". */
  readonly headerMark?: GridHeaderSlot;
  /**
   * Controls after a header's label and marks, such as a resize handle or a group's toggle: each keeps its own name,
   * which the header's name leaves out.
   */
  readonly headerEnd?: GridHeaderSlot;
  /**
   * Items for the column's header menu (`DropdownMenuItem`s and the like), one group per feature; `null` when the
   * feature has none for this column. The header shows its menu only when some feature has items.
   */
  readonly headerMenuItems?: GridHeaderSlot;
  readonly headerAttributes?: GridHeaderAttributesSlot;
  readonly wrapHeaderLabel?: GridHeaderLabelSlot;
  readonly rowAttributes?: GridRowAttributesSlot;
  readonly afterRow?: GridRowSlot;
  readonly wrapRow?: GridRowWrapSlot;
  /**
   * Wraps the table, such as in a React context its rows share. Every `wrapTable` encloses every `swapTable`, whatever
   * order the features are listed in, so what a swap shows in the table's place has the same contexts as the rows.
   */
  readonly wrapTable?: GridWrapSlot;
  readonly keepMounted?: GridKeepMountedSlot;
  /**
   * Shows the table, or something in its place (the rows as cards on a narrow screen). Applied inside every
   * `wrapTable`, so the contexts the rows use reach it too.
   */
  readonly swapTable?: GridWrapSlot;
  /**
   * Wraps everything the grid renders (toolbar, the parts above, the table, the footer and the overlay), such as in
   * a React context one feature shares between its toolbar, its cells and its dialog.
   */
  readonly wrapRoot?: GridWrapSlot;
}
