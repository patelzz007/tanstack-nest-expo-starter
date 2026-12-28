// Table copy: the types and templates are shared with the native kit (@repo/ui-kit-logic); the English defaults the web
// components use until an app passes its own are here.

import {
  buildTableEngineLabels,
  formatMessage,
  TABLE_ENGINE_MESSAGES_EN,
  type DataTableLabels,
  type MessageValues,
  type TableEngineLabels,
} from "@repo/ui-kit-logic";

export { formatDataTableLabel, type DataTableLabels, type TableEngineLabels } from "@repo/ui-kit-logic";

/** The copy of a table's pagination landmark. */
export interface PaginationLabels {
  /** Accessible name of the pagination `<nav>` landmark. */
  readonly ariaLabel: string;
  /** The visible text of the previous and next links. */
  readonly previous: string;
  readonly next: string;
  /** Their accessible names. */
  readonly previousAria: string;
  readonly nextAria: string;
  /** Screen-reader text of the skipped-pages ellipsis. */
  readonly morePages: string;
}

export const DEFAULT_PAGINATION_LABELS: PaginationLabels = {
  ariaLabel: "pagination",
  previous: "Previous",
  next: "Next",
  previousAria: "Go to previous page",
  nextAria: "Go to next page",
  morePages: "More pages",
};

/** The English copy `TableEngine`, `DataTable` and `Spreadsheet` share: column menus, row affordances and the pager. */
export const DEFAULT_TABLE_ENGINE_LABELS: TableEngineLabels = buildTableEngineLabels(
  TABLE_ENGINE_MESSAGES_EN,
  (message: string, values: MessageValues): string => formatMessage("en", message, values),
);

/** The English copy of `DataTable`. */
export const DEFAULT_DATA_TABLE_LABELS: DataTableLabels = {
  actionsMenuTitle: "Actions",
  openRowMenu: "Open row menu",
  actionsColumnHeader: "Actions",
  searchPlaceholder: "Search...",
  searchAriaLabel: "Search rows",
  clearSearchAriaLabel: "Clear search",
  noDataTitle: "No data available",
  noDataDescription: "Get started by adding your first item.",
  noResultsTitle: "No results found",
  noResultsDescription: "Try adjusting your search or filter criteria to find what you're looking for.",
  clearFilters: "Clear filters",
  selectAllAriaLabel: "Select all",
  selectRowAriaLabel: "Select row",
  selectAllPageRowsSelected: "All {pageCount} rows on this page are selected.",
  selectAllFilteredRows: "Select all {totalCount} rows",
  selectedRowCount: "1 row selected",
  selectedRowsCount: "{count} rows selected",
  allRowsSelected: "All {totalCount} rows selected",
  clearSelection: "Clear",
  deleteSelected: "Delete selected",
  mobileSelectAll: "Select all",
  export: "Export",
  exportAs: "Export as",
  exportCsv: "CSV",
  exportCsvDescription: "Comma-separated values",
  exportJson: "JSON",
  exportJsonDescription: "JavaScript object notation",
  exportPdf: "PDF",
  exportPdfDescription: "Portable document format",
  exportSpreadsheet: "Spreadsheet",
  exportSpreadsheetDescription: "Excel-compatible .xls",
  columnsToggle: "Columns",
  resultsCount: "{filtered} of {total} results",
  showingResults: "Showing {from} to {to} of {total} results",
  showPerPage: "Show",
  perPage: "per page",
  showingPageCount: "Showing {count} results",
  pageOfTotal: "Page {page} of {totalPages}",
  firstPageAriaLabel: "Go to first page",
  previousPageAriaLabel: "Go to previous page",
  nextPageAriaLabel: "Go to next page",
  lastPageAriaLabel: "Go to last page",
  goToPageAriaLabel: "Go to page {page}",
  pinColumnAriaLabel: "Pin column",
  unpinColumnAriaLabel: "Unpin column",
  exportCurrentPage: "Current page (CSV)",
  exportCurrentPageDescription: "Exports only the rows visible on this page",
  loadingTableAriaLabel: "Loading table data",
  filterAll: "All",
  filterOptionCount: "{label} ({count})",
  retry: "Try again",
  densityToggle: "Density",
  densityCompact: "Compact",
  densityComfortable: "Comfortable",
  densitySpacious: "Spacious",
  clearDateRange: "Clear dates",
  rowActionPending: "{label}…",
  rowActionFailed: "{label} failed. Try again",
  exportDialogTitle: "Export rows",
  exportDialogFormat: "Format",
  exportDialogRows: "Rows",
  exportDialogColumns: "Columns",
  exportScopeSelected: "Ticked rows ({count})",
  exportScopeMatching: "Rows that match ({count})",
  exportScopeAll: "Every row ({count})",
  exportDialogConfirm: "Export {count} rows",
  exportDialogCancel: "Cancel",
  editUndo: "Undo",
  editRedo: "Redo",
  cellEditFailed: "Could not save {column}. The old value is back.",
  detailPanelLabel: "Row details",
  detailPanelClose: "Close details",
  detailPanelPrevious: "Previous row",
  detailPanelNext: "Next row",
};
