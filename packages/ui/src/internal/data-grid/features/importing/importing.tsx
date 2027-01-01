// The import feature (#51, spec §5.11): an Import button at the end of the toolbar whose dialog walks one file through
// pick, preview, mapping, validation, saving and the result, with the consumer's schema and committer. The options
// it cannot honour are corrected when the grid is built and reported once as grid warnings. After records are saved,
// a server table reads its page again, so the new rows show; local rows are the consumer's array, which its committer
// changes itself.

import { DEFAULT_ERROR_REPORT_LABELS, type ErrorReportLabels, type ImportResult } from "@repo/ui-kit-logic";
import { DataTableImportDialog } from "@repo/ui/components/data-table/importing/data-table-import-dialog";

import { type GridFeature, type GridFeatureContext, localisedGridFeature } from "../../grid-feature";
import type { GridDataStatus } from "../../grid-runtime";
import { DEFAULT_IMPORTING_LABELS, type ImportingLabels } from "./importing-labels";
import { type ImportingConfig, type ImportingOptions, resolveImportingOptions } from "./importing-options";

/** The import dialog's words and its error report's, in the language on screen. */
export interface ImportingWords {
  readonly labels: ImportingLabels;
  readonly errorReportLabels: ErrorReportLabels;
}

declare module "../../grid-types" {
  interface GridFeatureConfig {
    readonly importing?: ImportingWords;
  }
}

/** Reads a server table again once an import has saved records. */
function refreshAfter<TRecord>(result: ImportResult<TRecord>, data: GridDataStatus): void {
  if (result.kind === "committed" && data.kind !== "local") data.retry();
}

/** An Import button that brings CSV, XLSX or JSON rows in through the consumer's schema and committer. */
export function importing<TRecord>(options: ImportingOptions<TRecord>): GridFeature {
  // Resolved once: every language's build shares the corrected options and says their warnings once.
  const { config: resolved, warnings } = resolveImportingOptions(options);
  return localisedGridFeature(
    (pack): ImportingWords => ({
      labels: { ...(pack?.importing ?? DEFAULT_IMPORTING_LABELS), ...options.labels },
      errorReportLabels: { ...(pack?.importReport ?? DEFAULT_ERROR_REPORT_LABELS), ...options.errorReportLabels },
    }),
    (words: ImportingWords): GridFeature => {
      const config: ImportingConfig<TRecord> = { ...resolved, ...words };
      return {
        id: "importing",
        requires: [],
        tableFeatures: {},
        config: { importing: words },
        setup: (context: GridFeatureContext): undefined => {
          for (const warning of warnings) context.warnings.warn(warning);
          return undefined;
        },
        slots: {
          toolbarEnd: (view) => (
            <DataTableImportDialog
              config={config}
              onFinished={(result: ImportResult<TRecord>): void => refreshAfter(result, view.runtime.data)}
            />
          ),
        },
      };
    },
  );
}
