// The column-sizing feature (spec §5.4 "column resizing" and "column auto-sizing", Phase 2.1). TanStack's column
// sizing keeps the widths (`columnSizing`, a controlled slice like any other) and its column resizing says which
// columns may resize (`enableResizing`); the renderer fixes each column at its width once sizing is registered. This
// module adds the parts: a handle on each resizable header's inline end that drags with any pointer, works from the
// keyboard as a focusable `separator`, and auto-sizes on a double-click or Enter; and the header-menu commands: fit
// to content, set an exact width (a field beside the header), reset, and fit or reset every column.
//
// TanStack's own drag handler (`header.getResizeHandler()`) is not used: it listens to mouse and touch events only,
// reads the direction from a table option fixed when the grid is built (before the document's direction is known on
// the client), and does not mirror an end-pinned column, whose handle sits on its inline start. The handle here uses
// pointer events, reads the direction where it is, and shares the table engine's resize maths.

import { gridWarning } from "@repo/ui-kit-logic";
import { DataTableColumnSizingItems } from "@repo/ui/components/data-table/columns/data-table-column-sizing-items";
import { DataTableResizeHandle } from "@repo/ui/components/data-table/columns/data-table-resize-handle";
import { columnResizingFeature, columnSizingFeature, type RowData } from "@tanstack/react-table";

import { type GridFeature, localisedGridFeature } from "../../grid-feature";
import type { GridColumnDefaults } from "../../grid-types";
import type { GridColumnBounds } from "./column-sizing-actions";
import { DEFAULT_COLUMN_SIZING_LABELS, type ColumnSizingLabels } from "./column-sizing-labels";
import type { GridResizeDirection, GridResizeSteps } from "./column-sizing-math";
import { createGridWidthEditorStore, type GridWidthEditorStore } from "./column-width-editor";

/** How the column-sizing feature behaves. */
export interface ColumnSizingOptions {
  /** A column's width when neither its definition nor the person set one; 150 pixels by default. */
  readonly defaultWidth?: number;
  /** The narrowest a column may be, unless its definition says (`minSize`); 60 pixels by default. */
  readonly minWidth?: number;
  /** The widest a column may be, unless its definition says (`maxSize`); 1000 pixels by default. */
  readonly maxWidth?: number;
  /** How far an arrow key moves a focused handle; 10 pixels by default. */
  readonly step?: number;
  /** How far Shift with an arrow key, or Shift with an arrow in the width field, moves it; 50 pixels by default. */
  readonly largeStep?: number;
  /**
   * The text direction the handles assume. By default each handle reads it from the nearest `dir` attribute when it is
   * used, so a right-to-left page needs nothing; set it when the direction comes from somewhere else.
   */
  readonly direction?: GridResizeDirection;
  readonly labels?: Partial<ColumnSizingLabels>;
}

/** What the column-sizing feature tells the rest of the grid. */
export interface ColumnSizingConfig {
  readonly bounds: GridColumnBounds;
  readonly steps: GridResizeSteps;
  readonly labels: ColumnSizingLabels;
  /** Which column's width field is open, per grid. */
  readonly widthEditor: GridWidthEditorStore;
}

declare module "../../grid-types" {
  interface GridFeatureConfig {
    readonly columnSizing?: ColumnSizingConfig;
  }
}

/** The name of a numeric option. */
type NumericOption = "defaultWidth" | "minWidth" | "maxWidth" | "step" | "largeStep";

const DEFAULTS: Readonly<Record<NumericOption, number>> = {
  defaultWidth: 150,
  minWidth: 60,
  maxWidth: 1000,
  step: 10,
  largeStep: 50,
};

/** The numeric options, each a positive number or its default, and the names of the ones that were not. */
function resolveNumbers(options: ColumnSizingOptions): {
  readonly values: Readonly<Record<NumericOption, number>>;
  readonly invalid: readonly NumericOption[];
} {
  const names: readonly NumericOption[] = ["defaultWidth", "minWidth", "maxWidth", "step", "largeStep"];
  const invalid = names.filter((name: NumericOption): boolean => {
    const value = options[name];
    return value !== undefined && !(Number.isFinite(value) && value > 0);
  });
  const valueOf = (name: NumericOption): number => (invalid.includes(name) ? DEFAULTS[name] : (options[name] ?? DEFAULTS[name]));
  const minWidth = valueOf("minWidth");
  const maxWidth = Math.max(minWidth, valueOf("maxWidth"));
  return {
    values: {
      defaultWidth: Math.min(Math.max(valueOf("defaultWidth"), minWidth), maxWidth),
      minWidth,
      maxWidth,
      step: valueOf("step"),
      largeStep: valueOf("largeStep"),
    },
    invalid,
  };
}

/** Resizable, auto-sizing columns with a pointer and keyboard handle and header-menu commands. */
export function columnSizing(options: ColumnSizingOptions = {}): GridFeature {
  const { values, invalid } = resolveNumbers(options);
  const bounds: GridColumnBounds = { size: values.defaultWidth, minSize: values.minWidth, maxSize: values.maxWidth };
  const steps: GridResizeSteps = { step: values.step, largeStep: values.largeStep };
  const { direction } = options;
  // One store for every language the feature is built for, so an open field survives a change of language.
  const widthEditor = createGridWidthEditorStore();
  return localisedGridFeature(
    (pack): ColumnSizingLabels => ({ ...(pack?.columnSizing ?? DEFAULT_COLUMN_SIZING_LABELS), ...options.labels }),
    (labels: ColumnSizingLabels): GridFeature => ({
      id: "columnSizing",
      requires: [],
      tableFeatures: { columnSizingFeature, columnResizingFeature },
      tableOptions: {
        enableColumnResizing: true,
        columnResizeMode: "onChange",
        ...(direction === undefined ? {} : { columnResizeDirection: direction }),
      },
      config: { columnSizing: { bounds, steps, labels, widthEditor } },
      columnDefaults: <TData extends RowData>(): GridColumnDefaults<TData> => ({
        size: values.defaultWidth,
        minSize: values.minWidth,
        maxSize: values.maxWidth,
      }),
      setup: ({ warnings }) => {
        for (const name of invalid) {
          warnings.warn(
            gridWarning("invalid-option", `columnSizing.${name}`, `columnSizing's ${name} must be a positive number.`),
          );
        }
        return undefined;
      },
      slots: {
        headerEnd: (header, view) =>
          header.column.getCanResize() ? (
            <DataTableResizeHandle
              header={header}
              view={view}
              labels={labels}
              bounds={bounds}
              steps={steps}
              widthEditor={widthEditor}
              {...(direction === undefined ? {} : { direction })}
            />
          ) : null,
        headerMenuItems: (header, view) =>
          header.subHeaders.length === 0 && header.column.getCanResize() ? (
            <DataTableColumnSizingItems header={header} view={view} labels={labels} bounds={bounds} widthEditor={widthEditor} />
          ) : null,
      },
    }),
  );
}
