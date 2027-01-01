// The rows of a Spreadsheet that works on its own copy (#51). Most sheets read through `useShowcaseDatasetSource`, and
// the API sorts, filters and searches them. A sheet whose formulas name other rows by position (a quote's subtotal,
// `=SUM(D1:D4)`) or that adds lines of its own cannot be reordered, so it reads its first rows once, in the API's
// order, and offers no sort or filter: nothing is ever sorted or filtered in the browser.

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
