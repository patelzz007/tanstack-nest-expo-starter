import { DocumentSectionRowSchema } from "@repo/contracts/showcase";
import { aggregation, DataTable, totals } from "@repo/ui/components/data-table";
import type * as React from "react";

import { useShowcaseDatasetRowsForAnalytics } from "@/features/showcase/application/showcase-dataset-source";

import { DataTableFrame } from "./data-table-frame";
import { FIRST_EIGHT_SECTIONS, getSectionId, SECTION_COLUMN_DEFS } from "./data-table-sample";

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
  // analytics: wired by the analytics track. Its totals (grouping, pivot) still run in the browser over the rows the
  // API sends, until the table reads them from QUERY /showcase-datasets/:id/analytics.
  const sections = useShowcaseDatasetRowsForAnalytics(FIRST_EIGHT_SECTIONS, DocumentSectionRowSchema);
  return (
    <DataTableFrame title="Page budget" description="The total and the average per section, under the rows.">
      <DataTable
        data={sections}
        columns={SECTION_COLUMN_DEFS}
        getRowId={getSectionId}
        aria-label="Page budget"
        features={FEATURES}
      />
    </DataTableFrame>
  );
}
