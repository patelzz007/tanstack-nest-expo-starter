"use client";

// The toolbar's export control (spec §5.10). With several formats it is a menu of them; with one, a button. Either
// opens the export dialog for that format, which reads the grid as it is at that moment. The writers of large formats
// load only when such a file is exported, and finished files go to the browser's downloads unless a sink is given.

import type { ExportFormat, FileSink } from "@repo/ui-kit-logic";
import { Button } from "@repo/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import type {
  DataTableExportSource,
  DataTableServerExport,
  ExportRowsChoice,
} from "@repo/ui/internal/data-grid/features/exporting/export-plan";
import {
  DEFAULT_EXPORT_WRITER_LOADERS,
  type ExportWriterLoaders,
} from "@repo/ui/internal/data-grid/features/exporting/export-writers";
import type { ExportingLabels } from "@repo/ui/internal/data-grid/features/exporting/exporting-labels";
import { DownloadIcon } from "lucide-react";
import * as React from "react";

import { DataTableExportDialog } from "./data-table-export-dialog";

/** The props of `DataTableExportMenu`. */
export interface DataTableExportMenuProps<TRow> {
  /** The formats offered, in the menu's order. */
  readonly formats: readonly ExportFormat[];
  /** Reads what the grid holds; called when the dialog opens. */
  readonly readSource: () => DataTableExportSource<TRow>;
  /** The consumer's server export; without it, "every matching row" is not offered (answer 38). */
  readonly serverExport?: DataTableServerExport;
  /** The formats the server export writes; every format by default. Another format offers no "every matching row". */
  readonly serverFormats?: readonly ExportFormat[];
  /** The rows the dialog opens on when nothing is selected and they are offered; this page by default. */
  readonly defaultRows?: ExportRowsChoice;
  readonly labels: ExportingLabels;
  /** Says a message through the grid's polite live region. */
  readonly announce: (message: string) => void;
  /** The writers; the kit's by default. */
  readonly loaders?: ExportWriterLoaders;
  /** Where finished files go; the browser's downloads by default. */
  readonly sink?: FileSink;
}

/** One opening of the dialog: its format and the grid as it was. */
interface Opening<TRow> {
  readonly number: number;
  readonly format: ExportFormat;
  readonly source: DataTableExportSource<TRow>;
}

/** An export menu (or button) and its dialog. */
export function DataTableExportMenu<TRow>(props: DataTableExportMenuProps<TRow>): React.JSX.Element | null {
  const { formats, readSource, serverExport, labels, announce } = props;
  const loaders = props.loaders ?? DEFAULT_EXPORT_WRITER_LOADERS;
  const [opening, setOpening] = React.useState<Opening<TRow> | null>(null);
  const only = formats.length === 1 ? formats.at(0) : undefined;
  if (formats.length === 0) return null;

  /** Opens the dialog for `format` over the grid as it is now. */
  const open = (format: ExportFormat): void => {
    setOpening((previous: Opening<TRow> | null): Opening<TRow> => ({
      number: (previous?.number ?? 0) + 1,
      format,
      source: readSource(),
    }));
  };

  return (
    <>
      {only === undefined ? (
        <DropdownMenu>
          <DropdownMenuTrigger data-slot="data-table-export-menu" render={<Button variant="outline" size="sm" />}>
            <DownloadIcon aria-hidden />
            {labels.menu}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuGroup>
              {formats.map((format: ExportFormat): React.JSX.Element => (
                <DropdownMenuItem key={format} onClick={(): void => open(format)}>
                  {labels.format(format)}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <Button data-slot="data-table-export-menu" variant="outline" size="sm" onClick={(): void => open(only)}>
          <DownloadIcon aria-hidden />
          {labels.title(only)}
        </Button>
      )}
      {opening === null ? null : (
        <DataTableExportDialog<TRow>
          key={opening.number}
          format={opening.format}
          source={opening.source}
          serverExport={
            props.serverFormats === undefined || props.serverFormats.includes(opening.format) ? serverExport : undefined
          }
          defaultRows={props.defaultRows ?? "current-page"}
          loaders={loaders}
          sink={props.sink}
          labels={labels}
          announce={announce}
          onClose={(): void => setOpening(null)}
        />
      )}
    </>
  );
}
