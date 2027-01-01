import { aggregation, DataTable, totals } from "@repo/ui/components/data-table";
import type * as React from "react";

import { DataTableFrame } from "./data-table-frame";
import { DOCUMENT_SECTIONS, getSectionId, SECTION_COLUMN_DEFS, type DocumentSection } from "./data-table-sample";

const SHOWN_SECTION_COUNT = 8;
const SECTIONS: readonly DocumentSection[] = DOCUMENT_SECTIONS.slice(0, SHOWN_SECTION_COUNT);

/**
 * The page budget's measures: the sum and the average of the target and the limit. The table works the figures out
 * exactly from the rows, so a total never drifts from what the rows say.
 */
const FEATURES = [
  aggregation({
    measures: [
      { column: "target", aggregations: ["sum", "average"] },
      { column: "limit", aggregations: ["sum", "average"] },
    ],
  }),
  totals({ labels: { grandTotal: "All sections" } }),
];

/**
 * A total row under the body, kept in view while the body scrolls: for each measured column, the sum and the average
 * per section. A column with no measure stays empty.
 */
export function DataTable25Example(): React.JSX.Element {
  return (
    <DataTableFrame title="Page budget" description="The total and the average per section, under the rows.">
      <DataTable
        data={SECTIONS}
        columns={SECTION_COLUMN_DEFS}
        getRowId={getSectionId}
        aria-label="Page budget"
        features={FEATURES}
      />
    </DataTableFrame>
  );
}
