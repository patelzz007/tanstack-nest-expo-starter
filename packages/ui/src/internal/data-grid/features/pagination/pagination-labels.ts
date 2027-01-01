// The pagination feature's copy, in English by default; a grid passes its own through `pagination({ labels })`.

import { formatRowCount } from "../row-selection/row-selection-labels";

/** The copy of the pager. */
export interface PaginationLabels {
  /** The accessible name of the pager's navigation landmark. */
  readonly navigation: string;
  /** The page-size select's label. */
  readonly rowsPerPage: string;
  readonly firstPage: string;
  readonly previousPage: string;
  readonly nextPage: string;
  readonly lastPage: string;
  /** The rows on screen, such as "1–50 of 200", or "1–50 of many" when the server does not count. */
  readonly range: (from: number, to: number, total: number | null) => string;
  /** How many rows the page holds when its place is not known, such as after a restored cursor. */
  readonly pageRows: (count: number) => string;
  /** The current page, such as "Page 2 of 5", or "Page 2" when the number of pages is not known. */
  readonly page: (page: number, pageCount: number | null) => string;
  /** The rows of a page whose number of pages is not known, such as "Rows 51–100". */
  readonly rows: (from: number, to: number) => string;
  /** The announcement after the page size changed. */
  readonly pageSizeChanged: (pageSize: number) => string;
}

/** The English copy. */
export const DEFAULT_PAGINATION_LABELS: PaginationLabels = {
  navigation: "Pages",
  rowsPerPage: "Rows per page",
  firstPage: "First page",
  previousPage: "Previous page",
  nextPage: "Next page",
  lastPage: "Last page",
  range: (from: number, to: number, total: number | null): string =>
    `${formatRowCount(from)}–${formatRowCount(to)} of ${total === null ? "many" : formatRowCount(total)}`,
  pageRows: (count: number): string => `${formatRowCount(count)} ${count === 1 ? "row" : "rows"} on this page`,
  page: (page: number, pageCount: number | null): string =>
    pageCount === null ? `Page ${String(page)}` : `Page ${String(page)} of ${String(pageCount)}`,
  rows: (from: number, to: number): string => `Rows ${formatRowCount(from)}–${formatRowCount(to)}`,
  pageSizeChanged: (pageSize: number): string => `${String(pageSize)} rows per page, page 1`,
};
