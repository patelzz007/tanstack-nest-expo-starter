// A preview of pasted lines for a showcase dataset (#51, D21): the API reads the text, maps each column to a field,
// checks every line as an added row would be and pages the lines, so what will import is the server's answer and
// nothing is read or checked in the browser. Nothing is stored until the lines are added.

import type { GridQuery, ShowcaseImportLine, ShowcaseImportPreview } from "@repo/contracts";
import {
  createGridQueryAdapter,
  type GridQueryPort,
  type ShowcaseImportPreviewInput,
  showcaseImportPreviewRequest,
  showcaseImportPreviewSource,
  useApiClient,
  useApiSuspenseQuery,
} from "@repo/query";
import * as React from "react";

/** The query the preview's headings, mapping and counts are read with: its first line is enough for them. */
const SUMMARY_QUERY: GridQuery = {
  sorting: [],
  filter: null,
  search: "",
  pagination: { kind: "offset", pageIndex: 0, pageSize: 1 },
  grouping: [],
};

/** A preview: its headings, mapping, line count and the values of each line that will import; and its lines' port. */
export interface ShowcaseImportReview {
  readonly preview: ShowcaseImportPreview;
  readonly lines: GridQueryPort<ShowcaseImportLine>;
}

/**
 * The API's preview of `text` for a dataset, its columns mapped as `mapping` says (or by their headings when it is
 * `null`), and a read port over its lines for a table. The render waits for the preview, on the server too. `mapping`
 * must keep its identity while it is the same, as a memo's does.
 */
export function useShowcaseImportPreview(
  datasetId: string,
  text: string,
  mapping: readonly (string | null)[] | null,
): ShowcaseImportReview {
  const client = useApiClient();
  const input = React.useMemo((): ShowcaseImportPreviewInput => ({ text, mapping }), [text, mapping]);
  const preview = useApiSuspenseQuery((api) =>
    api.showcaseDatasets.importPreview.queryOptions(showcaseImportPreviewRequest(datasetId, input, SUMMARY_QUERY)),
  );
  const lines = React.useMemo(
    (): GridQueryPort<ShowcaseImportLine> => createGridQueryAdapter(client, showcaseImportPreviewSource(datasetId, input)),
    [client, datasetId, input],
  );
  return { preview, lines };
}
