// What the pager shows and allows, from the grid's pagination, the rows on screen and what the data says (spec §5.2).
// Pure: the pager component reads it, and tests check it without rendering.
//
// Offset pages can be opened by number. Cursor pages are read from one cursor to the next, so the pager remembers the
// cursors it has passed (its history) to go back; it cannot jump to the last page. A server that does not count
// (`total` is `null`) has no last page either: an offset pager then goes on while a page comes back full.

import type { GridPagination } from "@repo/contracts";

/** The cursors of the pages passed, from the first page (`null`) to the current one. */
export type PagerHistory = readonly (string | null)[];

/** What the pager shows and which of its buttons work. */
export interface PagerView {
  /** The current page, from 1; `null` when the pager does not know where a cursor page sits. */
  readonly page: number | null;
  /** How many pages there are; `null` when nobody counted. */
  readonly pageCount: number | null;
  /** The first and last row on screen, from 1, or `null` when no row is shown or their place is not known. */
  readonly range: { readonly from: number; readonly to: number } | null;
  readonly rowsOnPage: number;
  readonly total: number | null;
  readonly canFirst: boolean;
  readonly canPrevious: boolean;
  readonly canNext: boolean;
  readonly canLast: boolean;
}

/** What the pager reads besides the pagination. */
export interface PagerInput {
  readonly rowsOnPage: number;
  readonly total: number | null;
  readonly nextCursor: string | null;
  readonly history: PagerHistory;
}

/** How many pages `total` rows fill, at least one; `null` when nobody counted. */
function pageCountOf(total: number | null, pageSize: number): number | null {
  return total === null ? null : Math.max(1, Math.ceil(total / pageSize));
}

/** The rows from `start` (0-based) when `rowsOnPage` are shown. */
function rangeFrom(start: number, rowsOnPage: number): PagerView["range"] {
  return rowsOnPage === 0 ? null : { from: start + 1, to: start + rowsOnPage };
}

/** Where a cursor sits in the history, from 0, or `null` when the history does not start at the first page or lacks it. */
export function cursorPageIndex(history: PagerHistory, cursor: string | null): number | null {
  const at = history.indexOf(cursor);
  return at === -1 || history.at(0) !== null ? null : at;
}

/** The pager's view of an offset or cursor page. */
export function pagerViewOf(pagination: GridPagination, input: PagerInput): PagerView {
  const { rowsOnPage, total } = input;
  const pageCount = pageCountOf(total, pagination.pageSize);
  if (pagination.kind === "offset") {
    const { pageIndex, pageSize } = pagination;
    const atEnd = pageCount === null ? rowsOnPage < pageSize : pageIndex >= pageCount - 1;
    return {
      page: pageIndex + 1,
      pageCount,
      range: rangeFrom(pageIndex * pageSize, rowsOnPage),
      rowsOnPage,
      total,
      canFirst: pageIndex > 0,
      canPrevious: pageIndex > 0,
      canNext: !atEnd,
      canLast: pageCount !== null && !atEnd,
    };
  }
  const index = cursorPageIndex(input.history, pagination.cursor);
  return {
    page: index === null ? null : index + 1,
    pageCount,
    range: index === null ? null : rangeFrom(index * pagination.pageSize, rowsOnPage),
    rowsOnPage,
    total,
    canFirst: pagination.cursor !== null,
    canPrevious: index === null ? pagination.cursor !== null : index > 0,
    canNext: input.nextCursor !== null,
    canLast: false,
  };
}

/** Where a pager button leads. */
export type PagerMove = "first" | "previous" | "next" | "last";

/** The pagination after a move, and the history the pager keeps then. */
export interface PagerStep {
  readonly pagination: GridPagination;
  readonly history: PagerHistory;
}

/** The page a move opens. A move the view does not allow keeps the page. */
export function pagerStep(pagination: GridPagination, move: PagerMove, view: PagerView, input: PagerInput): PagerStep {
  const { history } = input;
  if (pagination.kind === "offset") {
    const last = (view.pageCount ?? 1) - 1;
    const targets: Readonly<Record<PagerMove, number>> = {
      first: 0,
      previous: Math.max(0, pagination.pageIndex - 1),
      next: pagination.pageIndex + 1,
      last,
    };
    return { pagination: { ...pagination, pageIndex: targets[move] }, history };
  }
  const index = history.indexOf(pagination.cursor);
  if (move === "next" && input.nextCursor !== null) {
    const kept = index === -1 ? [pagination.cursor] : history.slice(0, index + 1);
    return { pagination: { ...pagination, cursor: input.nextCursor }, history: [...kept, input.nextCursor] };
  }
  if (move === "previous" && index > 0) {
    return { pagination: { ...pagination, cursor: history.at(index - 1) ?? null }, history };
  }
  // "First", "previous" from a page whose history is lost, and anything else start again.
  return { pagination: { ...pagination, cursor: null }, history: [null] };
}

/** The first page of the same kind and size. */
export function firstPageOf(pagination: GridPagination, pageSize: number = pagination.pageSize): GridPagination {
  return pagination.kind === "offset" ? { kind: "offset", pageIndex: 0, pageSize } : { kind: "cursor", cursor: null, pageSize };
}

/** Whether `pagination` is a first page. */
export function isFirstPage(pagination: GridPagination): boolean {
  return pagination.kind === "offset" ? pagination.pageIndex === 0 : pagination.cursor === null;
}

/**
 * What to announce after a move to `pagination`: its page among the pages, its rows when nobody counted, or `fallback`
 * (the button's name) when the pager does not know where a cursor page sits.
 */
export function pageAnnouncementOf(
  pagination: GridPagination,
  history: PagerHistory,
  total: number | null,
  labels: {
    readonly page: (page: number, pageCount: number | null) => string;
    readonly rows: (from: number, to: number) => string;
  },
  fallback: string,
): string {
  const { pageSize } = pagination;
  const index = pagination.kind === "offset" ? pagination.pageIndex : cursorPageIndex(history, pagination.cursor);
  const pageCount = pageCountOf(total, pageSize);
  if (index === null) return fallback;
  if (pageCount !== null) return labels.page(index + 1, pageCount);
  return labels.rows(index * pageSize + 1, (index + 1) * pageSize);
}
