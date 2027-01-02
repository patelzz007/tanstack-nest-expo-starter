import type { DataTableBulkSelectionContext, DataTableCheckboxConfig } from "@repo/ui-kit-logic";
import { DataTable } from "@repo/ui-native/components/data-table";
import type { LucideIcon } from "@repo/ui-native/components/icon";
import CircleCheckIcon from "lucide-react-native/icons/circle-check";
import * as React from "react";

import { useToast } from "../../../../providers/toast";
import { changeShowcaseRows, useShowcaseBulkTarget } from "../showcase-table-source";
import { type DocumentSection, SECTION_COLUMNS, sectionId, useSectionsTable } from "./data-table-sample";

const PAGE_SIZE = 5;

/** How many rows an action covers: the ticked rows, or every matching row once "select all" reaches past the page. */
export function selectedCount(rows: readonly DocumentSection[], context: DataTableBulkSelectionContext): number {
  return context.selectAllPages ? context.totalMatchingRows : rows.length;
}

// Tick rows on any page, or every row that matches: an action on more than the page asks first, with the count.
export function DataTable4Example(): React.JSX.Element {
  const toast = useToast();
  const { source, commands } = useSectionsTable();
  // With every matching row selected, the rows are read by the table's query, less the ones unticked.
  const target = useShowcaseBulkTarget(source, sectionId);
  const { idsOf } = target;
  const checkbox = React.useMemo(
    (): DataTableCheckboxConfig<DocumentSection, LucideIcon> => ({
      bulkActions: [
        {
          key: "mark-done",
          label: "Mark as done",
          icon: CircleCheckIcon,
          onClick: async (selected: DocumentSection[], context: DataTableBulkSelectionContext): Promise<void> => {
            // The rows are changed on the server, and the page is read again.
            const applied = await changeShowcaseRows(commands, await idsOf(selected), { status: "Done" });
            const count = String(selectedCount(selected, context));
            if (applied) {
              toast.success(`Marked ${count} as done`);
            } else {
              toast.error("Nothing was changed. Try again.", { title: `Could not mark ${count}` });
            }
          },
        },
      ],
      onDeleteAll: (selected: DocumentSection[], context: DataTableBulkSelectionContext): void => {
        toast.error("A demo: nothing was removed.", { title: `Removed ${String(selectedCount(selected, context))}` });
      },
    }),
    [commands, idsOf, toast],
  );
  return (
    <DataTable
      source={source}
      getRowId={sectionId}
      columns={SECTION_COLUMNS}
      checkbox={checkbox}
      onQueryChange={target.onQueryChange}
      onSelectionChange={target.onSelectionChange}
      pageSize={PAGE_SIZE}
      title="Bulk selection"
      description="Tick rows, or select every matching row, then act on them at once."
    />
  );
}
