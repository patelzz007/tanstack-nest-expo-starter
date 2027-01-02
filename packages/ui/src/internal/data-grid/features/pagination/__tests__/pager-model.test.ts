import type { GridPagination } from "@repo/contracts";
import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import {
  cursorPageIndex,
  firstPageOf,
  isFirstPage,
  pageAnnouncementOf,
  type PagerHistory,
  type PagerInput,
  pagerStep,
  pagerViewOf,
} from "../pager-model";
import { DEFAULT_PAGINATION_LABELS } from "../pagination-labels";

const offset = (pageIndex: number, pageSize = 10): GridPagination => ({ kind: "offset", pageIndex, pageSize });
const cursor = (at: string | null, pageSize = 10): GridPagination => ({ kind: "cursor", cursor: at, pageSize });
const input = (
  rowsOnPage: number,
  total: number | null,
  nextCursor: string | null = null,
  history: PagerHistory = [null],
): PagerInput => ({
  rowsOnPage,
  total,
  nextCursor,
  history,
});

describe("pagerViewOf", () => {
  it("counts offset pages and their rows, and stops at the ends", () => {
    expect(pagerViewOf(offset(0), input(10, 23))).toEqual({
      page: 1,
      pageCount: 3,
      range: { from: 1, to: 10 },
      rowsOnPage: 10,
      total: 23,
      canFirst: false,
      canPrevious: false,
      canNext: true,
      canLast: true,
    });
    const last = pagerViewOf(offset(2), input(3, 23));
    expect([last.range, last.canNext, last.canLast, last.canPrevious]).toEqual([{ from: 21, to: 23 }, false, false, true]);
    expect(pagerViewOf(offset(0), input(0, 0))).toMatchObject({ page: 1, pageCount: 1, range: null, canNext: false });
  });

  it("goes on while a page comes back full when nobody counts, with no last page", () => {
    expect(pagerViewOf(offset(1), input(10, null))).toMatchObject({ pageCount: null, canNext: true, canLast: false });
    expect(pagerViewOf(offset(1), input(4, null))).toMatchObject({ range: { from: 11, to: 14 }, canNext: false });
  });

  it("places a cursor page by its history, and never offers the last page", () => {
    expect(pagerViewOf(cursor("b"), input(10, 25, "c", [null, "b"]))).toEqual({
      page: 2,
      pageCount: 3,
      range: { from: 11, to: 20 },
      rowsOnPage: 10,
      total: 25,
      canFirst: true,
      canPrevious: true,
      canNext: true,
      canLast: false,
    });
    const lost = pagerViewOf(cursor("x"), input(10, null, null, [null]));
    expect([lost.page, lost.range, lost.canFirst, lost.canPrevious, lost.canNext]).toEqual([null, null, true, true, false]);
    expect(pagerViewOf(cursor(null), input(10, null, "b"))).toMatchObject({ page: 1, canFirst: false, canPrevious: false });
  });
});

describe("pagerStep", () => {
  it("moves an offset page to the first, previous, next and last page", () => {
    const view = pagerViewOf(offset(1), input(10, 35));
    const at = (move: "first" | "previous" | "next" | "last"): GridPagination =>
      pagerStep(offset(1), move, view, input(10, 35)).pagination;
    expect([at("first"), at("previous"), at("next"), at("last")]).toEqual([offset(0), offset(0), offset(2), offset(3)]);
    const unknown = pagerViewOf(offset(0), input(10, null));
    expect(pagerStep(offset(0), "last", unknown, input(10, null)).pagination).toEqual(offset(0));
  });

  it("follows the server's cursor forward and the history back", () => {
    const first = pagerStep(cursor(null), "next", pagerViewOf(cursor(null), input(10, null, "b")), input(10, null, "b"));
    expect(first).toEqual({ pagination: cursor("b"), history: [null, "b"] });
    const second = pagerStep(cursor("b"), "next", pagerViewOf(cursor("b"), input(10, null, "c", [null, "b", "z"])), {
      ...input(10, null, "c"),
      history: [null, "b", "z"],
    });
    expect(second.history).toEqual([null, "b", "c"]);
    const back = pagerStep(cursor("c"), "previous", pagerViewOf(cursor("c"), input(10, null)), {
      ...input(10, null),
      history: [null, "b", "c"],
    });
    expect(back).toEqual({ pagination: cursor("b"), history: [null, "b", "c"] });
    const home = { ...input(10, null), history: [null, "b"] };
    expect(pagerStep(cursor("b"), "previous", pagerViewOf(cursor("b"), home), home).pagination).toEqual(cursor(null));
    expect(pagerStep(cursor("c"), "first", pagerViewOf(cursor("c"), input(1, null)), input(1, null))).toEqual({
      pagination: cursor(null),
      history: [null],
    });
  });

  it("keeps a lost cursor as the start of a new history, and starts again from it when going back", () => {
    const lost = input(10, null, "y", ["x"]);
    expect(pagerStep(cursor("w"), "next", pagerViewOf(cursor("w"), lost), lost).history).toEqual(["w", "y"]);
    expect(pagerStep(cursor("x"), "previous", pagerViewOf(cursor("x"), lost), lost).pagination).toEqual(cursor(null));
    expect(pagerStep(cursor("x"), "next", pagerViewOf(cursor("x"), input(1, null)), input(1, null)).pagination).toEqual(
      cursor(null),
    );
  });

  it("never leaves the pages of a counted offset table", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 500 }),
        fc.integer({ min: 1, max: 50 }),
        fc.array(fc.constantFrom("first", "previous", "next", "last"), { maxLength: 20 }),
        (total, pageSize, moves) => {
          const end = moves.reduce(
            (page: GridPagination, move): GridPagination => {
              const rows = page.kind === "offset" ? Math.max(0, Math.min(pageSize, total - page.pageIndex * pageSize)) : 0;
              const view = pagerViewOf(page, input(rows, total));
              const allowed = { first: view.canFirst, previous: view.canPrevious, next: view.canNext, last: view.canLast };
              return allowed[move] ? pagerStep(page, move, view, input(rows, total)).pagination : page;
            },
            offset(0, pageSize),
          );
          const pageCount = Math.max(1, Math.ceil(total / pageSize));
          expect(end.kind === "offset" && end.pageIndex >= 0 && end.pageIndex < pageCount).toBe(true);
        },
      ),
      { numRuns: 60 },
    );
  });
});

describe("the first page and the announcement", () => {
  it("knows a first page and makes one of either kind", () => {
    expect([isFirstPage(offset(0)), isFirstPage(offset(1)), isFirstPage(cursor(null)), isFirstPage(cursor("a"))]).toEqual([
      true,
      false,
      true,
      false,
    ]);
    expect(firstPageOf(offset(3), 25)).toEqual(offset(0, 25));
    expect(firstPageOf(cursor("a"))).toEqual(cursor(null));
    expect(cursorPageIndex(["a", null], null)).toBeNull();
  });

  it("announces the page among the pages, the rows when nobody counts, or the fallback", () => {
    const labels = DEFAULT_PAGINATION_LABELS;
    expect(pageAnnouncementOf(offset(1), [null], 45, labels, "Next page")).toBe("Page 2 of 5");
    expect(pageAnnouncementOf(offset(5, 10), [null], null, labels, "Next page")).toBe("Rows 51–60");
    expect(pageAnnouncementOf(cursor("b"), [null, "b"], null, labels, "Next page")).toBe("Rows 11–20");
    expect(pageAnnouncementOf(cursor("b"), ["a", "b"], null, labels, "Next page")).toBe("Next page");
  });

  it("words the English copy", () => {
    const labels = DEFAULT_PAGINATION_LABELS;
    expect([labels.range(1, 50, null), labels.range(1, 50, 200), labels.pageRows(1), labels.pageRows(3)]).toEqual([
      "1–50 of many",
      "1–50 of 200",
      "1 row on this page",
      "3 rows on this page",
    ]);
    expect([labels.page(2, null), labels.pageSizeChanged(25)]).toEqual(["Page 2", "25 rows per page, page 1"]);
  });
});
