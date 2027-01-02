import {
  columnVisibility,
  DataTable,
  exporting,
  filtering,
  globalSearch,
  pagination,
  sorting,
  type DataTablePaginationLabels,
  type ExportingLabels,
  type GridLabels,
} from "@repo/ui/components/data-table";
import type * as React from "react";

import { DataTableFrame } from "./data-table-frame";
import {
  getSectionId,
  SECTION_COLUMN_DEFS,
  SECTION_FIRST_PAGE,
  SECTION_PAGE_SIZES,
  STATUS_FILTER_EDITOR,
  useSectionsSource,
} from "./data-table-sample";

/** A count of sections in words, one or many. */
export function sectionsCount(count: number): string {
  return count === 1 ? "1 section" : `${String(count)} sections`;
}

/** The pager's words: the page size's label, and the range shown ("many" when a server does not count). */
export const SECTION_PAGER_LABELS: Partial<DataTablePaginationLabels> = {
  rowsPerPage: "Sections a page",
  range: (from: number, to: number, total: number | null): string =>
    `Sections ${String(from)} to ${String(to)} of ${total === null ? "many" : String(total)}`,
};

/** The export's words: a Download menu, its dialog and its button, about sections rather than rows. */
export const SECTION_DOWNLOAD_LABELS: Partial<ExportingLabels> = {
  menu: "Download",
  title: (format): string => `Download the sections as ${format.toUpperCase()}`,
  currentPage: (count: number): string => `This page (${sectionsCount(count)})`,
  confirm: "Download",
};

/**
 * Only the words this table says differently. Each feature takes its own `labels`, and the table takes the core copy
 * (empty, no match, loading); everything left out keeps its English default. Copy that holds a number is a function,
 * so each language forms its own plurals. At module scope: the table reads its feature list once.
 */
const FEATURES = [
  globalSearch({
    labels: {
      label: "Search sections",
      placeholder: "Find a section or a reviewer",
      matches: (count: number): string => `${sectionsCount(count)} match`,
    },
  }),
  filtering({
    columns: { status: STATUS_FILTER_EDITOR },
    labels: { all: "Every status", clearAll: "Show every section" },
  }),
  sorting(),
  pagination({ pageSizes: SECTION_PAGE_SIZES, labels: SECTION_PAGER_LABELS }),
  columnVisibility({ labels: { trigger: "Fields", heading: "Show fields" } }),
  exporting({ formats: ["csv", "xlsx"], title: "proposal-sections", labels: SECTION_DOWNLOAD_LABELS }),
];

/** The table's own words: what it says with no rows, and with none matching. */
const LABELS: Partial<GridLabels> = {
  empty: "No sections yet",
  noResults: "No section matches. Try another word, or show every status.",
};

/**
 * The same table with its own wording: the search box, the filter, the pager, the menus, the download and the "no
 * match" state.
 */
export function DataTable27Example(): React.JSX.Element {
  const source = useSectionsSource();
  return (
    <DataTableFrame title="Proposal sections" description="Domain wording for every control.">
      <DataTable
        source={source}
        columns={SECTION_COLUMN_DEFS}
        getRowId={getSectionId}
        aria-label="Proposal sections"
        features={FEATURES}
        labels={LABELS}
        initialState={SECTION_FIRST_PAGE}
      />
    </DataTableFrame>
  );
}
