import { DocumentSectionRowSchema } from "@repo/contracts/showcase";
import {
  aggregation,
  DataTable,
  grouping,
  totals,
  type DataTableAnalyticsState,
  type GroupingLevelState,
} from "@repo/ui/components/data-table";
import { ToggleGroup, ToggleGroupItem } from "@repo/ui/components/toggle-group";
import * as React from "react";
import { z } from "zod";

import { useShowcaseDatasetRowsForAnalytics } from "@/features/showcase/application/showcase-dataset-source";

import { DataTableFrame } from "./data-table-frame";
import { getSectionId, SECTION_COLUMN_DEFS, SECTIONS_DATASET } from "./data-table-sample";

const groupBySchema = z.enum(["type", "reviewer", "none"]);
type GroupBy = z.output<typeof groupBySchema>;
const GROUP_BY_LABELS: Readonly<Record<GroupBy, string>> = { type: "Type", reviewer: "Reviewer", none: "No grouping" };

/**
 * Grouping by type or reviewer, chosen in the heading (so the table's own "Group by" menu is off), with each group's
 * section count and summed page budget in its header row, and the grand total at the foot.
 */
const FEATURES = [
  grouping({ columns: ["type", "reviewer"], control: false }),
  aggregation({
    measures: [
      { column: "target", aggregations: ["sum"] },
      { column: "limit", aggregations: ["sum"] },
    ],
  }),
  totals({ subtotals: "header" }),
];

/** The grouping levels for a choice: the column to group by, or none. */
export function groupingFor(groupBy: GroupBy): readonly GroupingLevelState[] {
  return groupBy === "none" ? [] : [{ column: groupBy }];
}

/**
 * Rows grouped by a column's value: each group is a row of its own with a toggle, the value, how many sections it
 * holds, and the page totals of its sections. Switch what the sections are grouped by in the heading.
 */
export function DataTable32Example(): React.JSX.Element {
  // analytics: wired by the analytics track. Its totals (grouping, pivot) still run in the browser over the rows the
  // API sends, until the table reads them from QUERY /showcase-datasets/:id/analytics.
  const sections = useShowcaseDatasetRowsForAnalytics(SECTIONS_DATASET, DocumentSectionRowSchema);
  const [groupBy, setGroupBy] = React.useState<GroupBy>("type");
  const analyticsState = React.useMemo((): Partial<DataTableAnalyticsState> => ({ grouping: groupingFor(groupBy) }), [groupBy]);

  const handleGroupByChange = React.useCallback((values: string[]): void => {
    const next = groupBySchema.safeParse(values.at(0));
    if (next.success) {
      setGroupBy(next.data);
    }
  }, []);

  return (
    <DataTableFrame
      title="Proposal sections"
      description="Grouped, with the page budget of each group."
      actions={
        <ToggleGroup variant="outline" size="sm" value={[groupBy]} onValueChange={handleGroupByChange} aria-label="Group by">
          {groupBySchema.options.map((option) => (
            <ToggleGroupItem key={option} value={option}>
              {GROUP_BY_LABELS[option]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      }
    >
      <DataTable
        data={sections}
        columns={SECTION_COLUMN_DEFS}
        getRowId={getSectionId}
        aria-label="Proposal sections"
        features={FEATURES}
        analyticsState={analyticsState}
      />
    </DataTableFrame>
  );
}
