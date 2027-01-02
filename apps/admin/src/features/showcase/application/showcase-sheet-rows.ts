// A dataset's rows as a sheet needs them beside the rows it shows (#51). Every Spreadsheet reads its own rows through a
// source (`useShowcaseDatasetSource`, or `useShowcaseWorkbookSheet` for a workbook sheet); this is what it reads besides:
// the dataset rows a workbook sheet joins a field from (a confidence, a growth, a decision), the figures a validator
// weighs a change against, the product the side panel shows. They come in the API's order, and are read again after a
// save, as every read of the dataset is; nothing is sorted or filtered in the browser.

import { type ShowcaseRowParser, useApiSuspenseQuery } from "@repo/query";
import * as React from "react";

/**
 * The first `count` rows of a dataset, in the API's order, parsed with `rowSchema`. The render waits for them, on the
 * server too, so the HTML carries the sheet. `rowSchema` must be the same object on every render, as a module's is.
 */
export function useShowcaseSheetRows<TRow>(
  datasetId: string,
  rowSchema: ShowcaseRowParser<TRow>,
  count: number,
): readonly TRow[] {
  const page = useApiSuspenseQuery((api) =>
    api.showcaseDatasets.page.queryOptions({
      params: { id: datasetId },
      body: {
        sorting: [],
        filter: null,
        search: "",
        // A page holds at least one row, so an empty dataset reads one empty page.
        pagination: { kind: "offset", pageIndex: 0, pageSize: Math.max(count, 1) },
        grouping: [],
      },
    }),
  );
  return React.useMemo((): readonly TRow[] => page.rows.map((row) => rowSchema.parse(row)), [page, rowSchema]);
}
