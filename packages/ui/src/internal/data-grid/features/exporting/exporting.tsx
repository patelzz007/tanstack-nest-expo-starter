// The export feature (#51, spec §5.10, answer 38): an Export menu at the end of the toolbar whose dialog reads the grid
// as it is when it opens: the rows on screen (a tree's open sub-rows under their parents, at their depth), every row the
// grid holds, sub-rows included (where selected rows are looked for), the selection when the grid can select, how many
// rows match and the query the grid shows. Every matching row goes through the consumer's server export, never through
// the grid. Only the table's columns are exported, and the engine has already removed the ones `meta.access` hides, so
// a column a person may not see never leaves (spec do 23).

import type { ExportFormat, FileSink } from "@repo/ui-kit-logic";
import { useDataTableCellFormat } from "@repo/ui/components/data-table-cells/shared/cell-format-context";
import { DataTableExportMenu } from "@repo/ui/components/data-table/exporting/data-table-export-menu";
import type { Row, RowData } from "@tanstack/react-table";
import type * as React from "react";

import { type GridFeature, localisedGridFeature } from "../../grid-feature";
import type { GridView } from "../../grid-runtime";
import type { GridTableFeatures } from "../../grid-types";
import { type ExportColumnHint, exportColumnsOf } from "./export-columns";
import { type DataTableExportSource, type DataTableServerExport, exportRowDepths, exportRowIds } from "./export-plan";
import type { ExportWriterLoaders } from "./export-writers";
import { DEFAULT_EXPORTING_LABELS, type ExportingLabels } from "./exporting-labels";

/** Every format, in the menu's order. */
export const DEFAULT_EXPORT_FORMATS: readonly ExportFormat[] = ["csv", "xlsx", "json", "pdf"];

/** How the export feature behaves. */
export interface ExportingOptions {
  /** The formats offered, in the menu's order; every format by default. */
  readonly formats?: readonly ExportFormat[];
  /** The consumer's server export, answering with a file; without it "every matching row" is not offered. */
  readonly serverExport?: DataTableServerExport;
  /** A column's value type, text or width in the file, by column id. */
  readonly columns?: Readonly<Record<string, ExportColumnHint>>;
  /** The file's title and the start of its name; the grid's id by default. */
  readonly title?: string;
  readonly labels?: Partial<ExportingLabels>;
  /** The writers; the kit's by default (XLSX and PDF load only when used). */
  readonly loaders?: ExportWriterLoaders;
  /** Where finished files go; the browser's downloads by default. */
  readonly sink?: FileSink;
}

/** What the export feature tells the rest of the grid. */
export interface ExportingConfig {
  readonly formats: readonly ExportFormat[];
  readonly labels: ExportingLabels;
}

declare module "../../grid-types" {
  interface GridFeatureConfig {
    readonly exporting?: ExportingConfig;
  }
}

/** The props of `ExportControl`. */
interface ExportControlProps<TData extends RowData> {
  readonly view: GridView<TData>;
  readonly options: ExportingOptions;
  readonly config: ExportingConfig;
}

/** The originals of TanStack rows. */
function originals<TData extends RowData>(rows: readonly Row<GridTableFeatures, TData>[]): TData[] {
  return rows.map((row: Row<GridTableFeatures, TData>): TData => row.original);
}

/** The export menu over the live grid, written in the viewer's locale and zone. */
function ExportControl<TData extends RowData>({ view, options, config }: ExportControlProps<TData>): React.JSX.Element | null {
  const { region } = useDataTableCellFormat();

  /** The grid as it is now. */
  const readSource = (): DataTableExportSource<TData> => {
    const { table, runtime } = view;
    // Every row the grid holds, a tree's sub-rows included, each under its own id; the rows on screen with their depth.
    const loaded = table.getCoreRowModel().flatRows;
    const shown = table.getRowModel().rows;
    const page = originals(shown);
    return {
      title: options.title ?? runtime.id,
      columns: exportColumnsOf(table, {
        ...(options.columns === undefined ? {} : { hints: options.columns }),
        sample: page,
        locale: region.locale,
        timeZone: region.timeZone,
      }),
      rowId: exportRowIds(loaded),
      depthOf: exportRowDepths(shown),
      currentPage: page,
      loadedRows: originals(loaded),
      selection: runtime.features.has("rowSelection") ? runtime.state.rowSelection : null,
      matchingCount: runtime.data.total,
      query: runtime.query,
      timeZone: region.timeZone,
    };
  };

  return (
    <DataTableExportMenu<TData>
      formats={config.formats}
      readSource={readSource}
      labels={config.labels}
      announce={view.runtime.announce}
      {...(options.serverExport === undefined ? {} : { serverExport: options.serverExport })}
      {...(options.loaders === undefined ? {} : { loaders: options.loaders })}
      {...(options.sink === undefined ? {} : { sink: options.sink })}
    />
  );
}

/** An Export menu that writes the page, the selection or every matching row as CSV, XLSX, JSON or PDF. */
export function exporting(options: ExportingOptions = {}): GridFeature {
  const formats = options.formats ?? DEFAULT_EXPORT_FORMATS;
  return localisedGridFeature(
    (pack): ExportingLabels => ({ ...(pack?.exporting ?? DEFAULT_EXPORTING_LABELS), ...options.labels }),
    (labels: ExportingLabels): GridFeature => {
      const config: ExportingConfig = { formats, labels };
      return {
        id: "exporting",
        requires: [],
        tableFeatures: {},
        config: { exporting: config },
        slots: {
          toolbarEnd: (view) => <ExportControl view={view} options={options} config={config} />,
        },
      };
    },
  );
}
