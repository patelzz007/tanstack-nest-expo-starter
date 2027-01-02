import { DataTable, mobileCards, pagination, rowActions, type RowAction } from "@repo/ui/components/data-table";
import { toastMessage } from "@repo/ui/components/toast";
import { Eye } from "lucide-react";
import type * as React from "react";

import {
  getSectionId,
  SECTION_COLUMN_DEFS,
  SECTION_FIRST_PAGE,
  SECTION_PAGE_SIZES,
  useSectionsSource,
} from "./data-table-sample";

/** Tells the reader which section they asked to view, by the title the row shows: an action works for any row type. */
function viewSection(header: string): void {
  toastMessage.info({ title: `Viewing "${header}"` });
}

const VIEW: RowAction = {
  id: "view",
  label: "View",
  icon: <Eye aria-hidden="true" />,
  onSelect: (row): void => viewSection(row.getValue<string>("header")),
};

/**
 * `mobileCards()` draws each row as a card below the `md` breakpoint: the first column is the card's title, the other
 * columns are name and value pairs, and the row's actions menu sits at the card's end. From `md` up it is a table.
 */
const FEATURES = [
  mobileCards({ breakpoint: "md" }),
  rowActions({ actions: [VIEW] }),
  pagination({ pageSizes: SECTION_PAGE_SIZES }),
];

/** Narrow the window below 768px to see the rows as cards, each with its actions menu. */
export function DataTable14Example(): React.JSX.Element {
  const source = useSectionsSource();
  return (
    <DataTable
      source={source}
      columns={SECTION_COLUMN_DEFS}
      getRowId={getSectionId}
      aria-label="Proposal sections"
      features={FEATURES}
      initialState={SECTION_FIRST_PAGE}
    />
  );
}
