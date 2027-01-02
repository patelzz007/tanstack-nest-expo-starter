// The data grid's words in the four packs (#51, plan 12.4). Each feature's English defaults must equal the English
// pack word for word, so a grid reads the same with or without a provider; every other pack must say each thing in its
// own words, with its own plurals and numbers.

import type { GridFieldKind, GridFilterCombinator } from "@repo/contracts";
import {
  DEFAULT_ERROR_REPORT_LABELS,
  type ExportFormat,
  type FormulaErrorReason,
  type ImportProgress,
  type WorkbookCellRefusal,
  type WorkbookColumn,
} from "@repo/ui-kit-logic";
import {
  DEFAULT_AGGREGATION_LABELS,
  DEFAULT_ANALYTICS_LABELS,
  DEFAULT_BULK_ACTIONS_LABELS,
  DEFAULT_COLUMN_GROUPS_LABELS,
  DEFAULT_COLUMN_LAYOUT_LABELS,
  DEFAULT_COLUMN_ORDERING_LABELS,
  DEFAULT_COLUMN_PINNING_LABELS,
  DEFAULT_COLUMN_SIZING_LABELS,
  DEFAULT_COLUMN_VISIBILITY_LABELS,
  DEFAULT_DENSITY_LABELS,
  DEFAULT_DETAIL_PANEL_LABELS,
  DEFAULT_DRAFT_ROWS_LABELS,
  DEFAULT_EDITING_LABELS,
  DEFAULT_EXPANDING_LABELS,
  DEFAULT_EXPORTING_LABELS,
  DEFAULT_FILTER_BUILDER_LABELS,
  DEFAULT_FILTER_CHIPS_LABELS,
  DEFAULT_FILTERING_LABELS,
  DEFAULT_GLOBAL_SEARCH_LABELS,
  DEFAULT_GROUPING_LABELS,
  DEFAULT_IMPORTING_LABELS,
  DEFAULT_INFINITE_SCROLL_LABELS,
  DEFAULT_MOBILE_CARDS_LABELS,
  DEFAULT_PAGINATION_LABELS,
  DEFAULT_PIVOT_LABELS,
  DEFAULT_QUICK_FILTERS_LABELS,
  DEFAULT_ROW_ACTIONS_LABELS,
  DEFAULT_ROW_COMMANDS_LABELS,
  DEFAULT_ROW_PINNING_LABELS,
  DEFAULT_ROW_REORDER_LABELS,
  DEFAULT_ROW_SELECTION_LABELS,
  DEFAULT_ROW_STATUS_LABELS,
  DEFAULT_SAVED_FILTERS_LABELS,
  DEFAULT_SAVED_VIEWS_LABELS,
  DEFAULT_SIDE_SHEET_LABELS,
  DEFAULT_SORTING_LABELS,
  DEFAULT_TOTALS_LABELS,
  type EditingLabels,
  type EditingProblemLabels,
  type GroupingLabels,
  type PivotLabels,
  type SavedFiltersLabels,
  type SavedViewsLabels,
} from "@repo/ui/components/data-table";
import type { SpreadsheetLabels } from "@repo/ui/components/spreadsheet";
import { DEFAULT_SPREADSHEET_LABELS } from "@repo/ui/components/spreadsheet";
import { DEFAULT_GRID_LABELS } from "@repo/ui/internal/data-grid";
import type { DraftProblem, FilterBuilderOperator } from "@repo/ui/internal/data-grid/features/filter-builder/filter-draft";
import { UI_KIT_LANGUAGE_PACKS } from "@repo/ui/lib/labels/all-language-packs";
import { UI_KIT_LABELS_EN } from "@repo/ui/lib/labels/en";
import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";

const EN = UI_KIT_LABELS_EN.dataGrid;

/** The plain strings of a label set, by key: what must match word for word. */
function stringsOf(labels: object): Readonly<Record<string, string>> {
  return Object.fromEntries(
    Object.entries(labels).flatMap(([key, value]: readonly [string, string | object]): readonly (readonly [string, string])[] => {
      const text = z.string().safeParse(value);
      return text.success ? [[key, text.data]] : [];
    }),
  );
}

/** The languages other than English. */
const TRANSLATED: readonly ("ms" | "zh-Hans" | "ta")[] = ["ms", "zh-Hans", "ta"];
const DIRECTIONS: readonly ("asc" | "desc")[] = ["asc", "desc"];
const SIDES: readonly ("start" | "end")[] = ["start", "end"];
const PIN_PLACES: readonly ("top" | "bottom" | false)[] = ["top", "bottom", false];
const ROW_WORDS: readonly ("menu" | "confirmTitle" | "duplicated" | "deleted" | "restored" | "softDeleted")[] = [
  "menu",
  "confirmTitle",
  "duplicated",
  "deleted",
  "restored",
  "softDeleted",
];

const COMBINATORS: readonly GridFilterCombinator[] = ["and", "or"];
const KINDS: readonly GridFieldKind[] = ["text", "number", "boolean", "instant", "date", "enum", "multi"];
const OPERATORS: readonly FilterBuilderOperator[] = [
  "contains",
  "notContains",
  "startsWith",
  "endsWith",
  "eq",
  "neq",
  "lt",
  "lte",
  "gt",
  "gte",
  "between",
  "in",
  "notIn",
  "on",
  "notOn",
  "before",
  "onOrAfter",
  "days",
  "isEmpty",
  "isNotEmpty",
];
const IMPORT_PHASES: readonly ImportProgress["phase"][] = ["reading", "parsing", "validating", "committing"];
const EXPORT_FORMATS: readonly ExportFormat[] = ["csv", "xlsx", "json", "pdf"];
const VIEW_WORDS = [
  "triggerWithView",
  "update",
  "rename",
  "duplicate",
  "setDefault",
  "clearDefault",
  "delete",
  "copyName",
  "deleteTitle",
  "applied",
  "saved",
  "deleted",
] satisfies readonly (keyof SavedViewsLabels)[];
const FILTER_WORDS = [
  "rename",
  "delete",
  "deleteTitle",
  "applied",
  "saved",
  "deleted",
  "alreadySaved",
] satisfies readonly (keyof SavedFiltersLabels)[];
const EDIT_WORDS = [
  "editing",
  "saved",
  "conflict",
  "unavailable",
  "undone",
  "redone",
  "undoStep",
  "redoStep",
] satisfies readonly (keyof EditingLabels)[];
const EDIT_PROBLEMS = [
  "tooPrecise",
  "tooSmall",
  "tooSmallExclusive",
  "tooBig",
  "tooBigExclusive",
  "tooShort",
  "tooLong",
  "tooFew",
  "tooMany",
] satisfies readonly (keyof EditingProblemLabels)[];
const PROBLEMS: readonly DraftProblem[] = ["missing-value", "invalid-number", "invalid-day", "invalid-range", "no-options"];

/** Counts that exercise every plural branch and the thousands separator. */
const COUNTS: readonly number[] = [0, 1, 2, 1234];

describe("the data grid's English defaults are the English pack", () => {
  it("core copy", () => {
    expect(stringsOf(DEFAULT_GRID_LABELS)).toStrictEqual(stringsOf(EN.grid));
    expect(DEFAULT_GRID_LABELS.columnMenu("Amount")).toBe(EN.grid.columnMenu("Amount"));
  });

  it("sorting", () => {
    const own = DEFAULT_SORTING_LABELS;
    expect(stringsOf(own)).toStrictEqual(stringsOf(EN.sorting));
    expect(own.priority(2, 3)).toBe(EN.sorting.priority(2, 3));
    for (const direction of DIRECTIONS) {
      expect(own.sorted("Name", direction, 1, 1)).toBe(EN.sorting.sorted("Name", direction, 1, 1));
      expect(own.sorted("Name", direction, 2, 3)).toBe(EN.sorting.sorted("Name", direction, 2, 3));
    }
    expect(own.cleared("Name")).toBe(EN.sorting.cleared("Name"));
  });

  it("filtering and search", () => {
    expect(stringsOf(DEFAULT_FILTERING_LABELS)).toStrictEqual(stringsOf(EN.filtering));
    expect(DEFAULT_FILTERING_LABELS.filterBy("Region")).toBe(EN.filtering.filterBy("Region"));
    expect(DEFAULT_FILTERING_LABELS.clearFilter("Region")).toBe(EN.filtering.clearFilter("Region"));
    for (const count of COUNTS) {
      expect(DEFAULT_FILTERING_LABELS.optionCount("North", count)).toBe(EN.filtering.optionCount("North", count));
      expect(DEFAULT_FILTERING_LABELS.selected(count)).toBe(EN.filtering.selected(count));
    }
    expect(stringsOf(DEFAULT_GLOBAL_SEARCH_LABELS)).toStrictEqual(stringsOf(EN.globalSearch));
    for (const count of [null, ...COUNTS]) {
      expect(DEFAULT_FILTERING_LABELS.results(count)).toBe(EN.filtering.results(count));
      expect(DEFAULT_GLOBAL_SEARCH_LABELS.cleared(count)).toBe(EN.globalSearch.cleared(count));
    }
    for (const count of COUNTS) {
      expect(DEFAULT_GLOBAL_SEARCH_LABELS.matches(count)).toBe(EN.globalSearch.matches(count));
    }
  });

  it("the filter builder, the chips and the quick filters", () => {
    const builder = DEFAULT_FILTER_BUILDER_LABELS;
    expect(stringsOf(builder)).toStrictEqual(stringsOf(EN.filterBuilder));
    for (const count of COUNTS) {
      expect(builder.trigger(count)).toBe(EN.filterBuilder.trigger(count));
      expect(builder.needsAttention(count)).toBe(EN.filterBuilder.needsAttention(count));
    }
    for (const combinator of COMBINATORS) {
      expect(builder.combinatorName(combinator)).toBe(EN.filterBuilder.combinatorName(combinator));
    }
    for (const operator of OPERATORS) {
      for (const kind of KINDS) {
        expect(builder.operatorName(operator, kind)).toBe(EN.filterBuilder.operatorName(operator, kind));
        expect(DEFAULT_FILTER_CHIPS_LABELS.operatorName(operator, kind)).toBe(EN.filterChips.operatorName(operator, kind));
      }
    }
    for (const problem of PROBLEMS) expect(builder.problem(problem)).toBe(EN.filterBuilder.problem(problem));
    expect(builder.kept("Owner")).toBe(EN.filterBuilder.kept("Owner"));
    const chips = DEFAULT_FILTER_CHIPS_LABELS;
    expect(stringsOf(chips)).toStrictEqual(stringsOf(EN.filterChips));
    expect(chips.search("milk")).toBe(EN.filterChips.search("milk"));
    expect(chips.range("1", "5")).toBe(EN.filterChips.range("1", "5"));
    expect(chips.list(["Open", "Closed"])).toBe(EN.filterChips.list(["Open", "Closed"]));
    expect(chips.text("milk")).toBe(EN.filterChips.text("milk"));
    expect(chips.remove("Status is Open")).toBe(EN.filterChips.remove("Status is Open"));
    expect(DEFAULT_QUICK_FILTERS_LABELS).toStrictEqual(EN.quickFilters);
  });

  it("the saved views and the saved filters", () => {
    const views = DEFAULT_SAVED_VIEWS_LABELS;
    expect(stringsOf(views)).toStrictEqual(stringsOf(EN.savedViews));
    expect(views.errors).toStrictEqual(EN.savedViews.errors);
    for (const word of VIEW_WORDS) expect(views[word]("Finance")).toBe(EN.savedViews[word]("Finance"));
    const filters = DEFAULT_SAVED_FILTERS_LABELS;
    expect(stringsOf(filters)).toStrictEqual(stringsOf(EN.savedFilters));
    expect(filters.errors).toStrictEqual(EN.savedFilters.errors);
    for (const word of FILTER_WORDS) expect(filters[word]("Overdue")).toBe(EN.savedFilters[word]("Overdue"));
  });

  it("the export menu and dialog", () => {
    const own = DEFAULT_EXPORTING_LABELS;
    expect(stringsOf(own)).toStrictEqual(stringsOf(EN.exporting));
    for (const format of EXPORT_FORMATS) {
      expect(own.format(format)).toBe(EN.exporting.format(format));
      expect(own.title(format)).toBe(EN.exporting.title(format));
    }
    for (const count of [null, ...COUNTS]) {
      expect(own.selected(count)).toBe(EN.exporting.selected(count));
      expect(own.allMatching(count)).toBe(EN.exporting.allMatching(count));
      expect(own.done("orders.csv", count)).toBe(EN.exporting.done("orders.csv", count));
    }
    for (const count of COUNTS) {
      expect(own.currentPage(count)).toBe(EN.exporting.currentPage(count));
      expect(own.visibleColumns(count)).toBe(EN.exporting.visibleColumns(count));
      expect(own.allColumns(count)).toBe(EN.exporting.allColumns(count));
    }
  });

  it("the import dialog and its error report", () => {
    const own = DEFAULT_IMPORTING_LABELS;
    expect(stringsOf(own)).toStrictEqual(stringsOf(EN.importing));
    expect(own.formatNames).toStrictEqual(EN.importing.formatNames);
    expect(own.limits("CSV, JSON", 50_000)).toBe(EN.importing.limits("CSV, JSON", 50_000));
    expect(own.reading("orders.csv")).toBe(EN.importing.reading("orders.csv"));
    for (const phase of IMPORT_PHASES) {
      for (const progress of [
        { phase, done: 0, total: null },
        { phase, done: 1234, total: 5000 },
      ] satisfies readonly ImportProgress[]) {
        expect(own.progress(progress)).toBe(EN.importing.progress(progress));
      }
    }
    for (const count of COUNTS) {
      expect(own.previewTitle("orders.csv", count)).toBe(EN.importing.previewTitle("orders.csv", count));
      expect(own.sampleCaption(5, count)).toBe(EN.importing.sampleCaption(5, count));
      expect(own.run(count)).toBe(EN.importing.run(count));
      expect(own.committed(count)).toBe(EN.importing.committed(count));
      expect(own.skipped(count)).toBe(EN.importing.skipped(count));
      expect(own.rejected(count)).toBe(EN.importing.rejected(count));
      expect(own.moreErrors(count)).toBe(EN.importing.moreErrors(count));
    }
    expect(own.errorRow(1234, null, "Too long")).toBe(EN.importing.errorRow(1234, null, "Too long"));
    expect(own.errorRow(2, "Email", "Too long")).toBe(EN.importing.errorRow(2, "Email", "Too long"));
    expect(DEFAULT_ERROR_REPORT_LABELS).toStrictEqual(EN.importReport);
  });

  it("pages and infinite loading", () => {
    const own = DEFAULT_PAGINATION_LABELS;
    expect(stringsOf(own)).toStrictEqual(stringsOf(EN.pagination));
    expect(own.range(1, 50, 1234)).toBe(EN.pagination.range(1, 50, 1234));
    expect(own.range(1001, 1050, null)).toBe(EN.pagination.range(1001, 1050, null));
    expect(own.page(2, 5)).toBe(EN.pagination.page(2, 5));
    expect(own.page(2, null)).toBe(EN.pagination.page(2, null));
    expect(own.rows(1051, 1100)).toBe(EN.pagination.rows(1051, 1100));
    expect(own.pageSizeChanged(25)).toBe(EN.pagination.pageSizeChanged(25));
    expect(stringsOf(DEFAULT_INFINITE_SCROLL_LABELS)).toStrictEqual(stringsOf(EN.infiniteScroll));
    for (const count of COUNTS) {
      expect(own.pageRows(count)).toBe(EN.pagination.pageRows(count));
      expect(DEFAULT_INFINITE_SCROLL_LABELS.allLoaded(count)).toBe(EN.infiniteScroll.allLoaded(count));
      expect(DEFAULT_INFINITE_SCROLL_LABELS.loaded(count)).toBe(EN.infiniteScroll.loaded(count));
      expect(DEFAULT_MOBILE_CARDS_LABELS.showMore(count)).toBe(EN.mobileCards.showMore(count));
      expect(DEFAULT_MOBILE_CARDS_LABELS.shown(count, count)).toBe(EN.mobileCards.shown(count, count));
      expect(DEFAULT_MOBILE_CARDS_LABELS.shown(1, count)).toBe(EN.mobileCards.shown(1, count));
    }
  });

  it("column visibility, sizing, pinning and groups", () => {
    expect(stringsOf(DEFAULT_COLUMN_VISIBILITY_LABELS)).toStrictEqual(stringsOf(EN.columnVisibility));
    expect(DEFAULT_COLUMN_VISIBILITY_LABELS.shown("Amount")).toBe(EN.columnVisibility.shown("Amount"));
    expect(DEFAULT_COLUMN_VISIBILITY_LABELS.hidden("Amount")).toBe(EN.columnVisibility.hidden("Amount"));
    const sizing = DEFAULT_COLUMN_SIZING_LABELS;
    expect(stringsOf(sizing)).toStrictEqual(stringsOf(EN.columnSizing));
    expect(sizing.resizeHandle("Amount")).toBe(EN.columnSizing.resizeHandle("Amount"));
    expect(sizing.width(160)).toBe(EN.columnSizing.width(160));
    expect(sizing.readout(160)).toBe(EN.columnSizing.readout(160));
    expect(sizing.heading(160)).toBe(EN.columnSizing.heading(160));
    expect(sizing.setWidthTitle("Amount")).toBe(EN.columnSizing.setWidthTitle("Amount"));
    expect(sizing.setWidthHint(60, 1000)).toBe(EN.columnSizing.setWidthHint(60, 1000));
    expect(sizing.resized("Amount", 160)).toBe(EN.columnSizing.resized("Amount", 160));
    expect(sizing.wasReset("Amount", 160)).toBe(EN.columnSizing.wasReset("Amount", 160));
    for (const count of COUNTS) expect(sizing.autoSizedAll(count)).toBe(EN.columnSizing.autoSizedAll(count));
    expect(stringsOf(DEFAULT_COLUMN_PINNING_LABELS)).toStrictEqual(stringsOf(EN.columnPinning));
    for (const side of SIDES) {
      expect(DEFAULT_COLUMN_PINNING_LABELS.pinned("Name", side)).toBe(EN.columnPinning.pinned("Name", side));
    }
    expect(DEFAULT_COLUMN_PINNING_LABELS.unpinned("Name")).toBe(EN.columnPinning.unpinned("Name"));
    const groups = DEFAULT_COLUMN_GROUPS_LABELS;
    expect(groups.collapse("Money")).toBe(EN.columnGroups.collapse("Money"));
    expect(groups.expand("Money")).toBe(EN.columnGroups.expand("Money"));
    expect(groups.collapsed("Money")).toBe(EN.columnGroups.collapsed("Money"));
    expect(groups.expanded("Money")).toBe(EN.columnGroups.expanded("Money"));
  });

  it("column order, layouts and density", () => {
    const own = DEFAULT_COLUMN_ORDERING_LABELS;
    expect(stringsOf(own)).toStrictEqual(stringsOf(EN.columnOrdering));
    expect(own.blocks).toStrictEqual(EN.columnOrdering.blocks);
    expect(own.drag("Name")).toBe(EN.columnOrdering.drag("Name"));
    expect(own.moveUp("Name")).toBe(EN.columnOrdering.moveUp("Name"));
    expect(own.moveDown("Name")).toBe(EN.columnOrdering.moveDown("Name"));
    expect(own.moved("Name", 2, 5)).toBe(EN.columnOrdering.moved("Name", 2, 5));
    expect(own.pickedUp("Name", 2, 5)).toBe(EN.columnOrdering.pickedUp("Name", 2, 5));
    expect(own.over("Name", 2, 5)).toBe(EN.columnOrdering.over("Name", 2, 5));
    expect(own.cancelled("Name", 2, 5)).toBe(EN.columnOrdering.cancelled("Name", 2, 5));
    expect(own.unchanged("Name")).toBe(EN.columnOrdering.unchanged("Name"));
    expect(stringsOf(DEFAULT_COLUMN_LAYOUT_LABELS)).toStrictEqual(stringsOf(EN.columnLayout));
    expect(DEFAULT_COLUMN_LAYOUT_LABELS.applied("Finance")).toBe(EN.columnLayout.applied("Finance"));
    expect(stringsOf(DEFAULT_DENSITY_LABELS)).toStrictEqual(stringsOf(EN.density));
    expect(DEFAULT_DENSITY_LABELS.names).toStrictEqual(EN.density.names);
    expect(DEFAULT_DENSITY_LABELS.changed("Compact")).toBe(EN.density.changed("Compact"));
  });

  it("selection and bulk actions", () => {
    const own = DEFAULT_ROW_SELECTION_LABELS;
    expect(stringsOf(own)).toStrictEqual(stringsOf(EN.rowSelection));
    expect(own.selectRow("INV-1")).toBe(EN.rowSelection.selectRow("INV-1"));
    for (const count of [null, ...COUNTS]) {
      expect(own.selectAllMatching(count)).toBe(EN.rowSelection.selectAllMatching(count));
      expect(own.selectedCount(count)).toBe(EN.rowSelection.selectedCount(count));
      for (const excluded of [0, 3]) {
        expect(own.allMatchingSelected(count, excluded)).toBe(EN.rowSelection.allMatchingSelected(count, excluded));
      }
      for (const allMatching of [true, false]) {
        expect(DEFAULT_BULK_ACTIONS_LABELS.selected(count, allMatching)).toBe(EN.bulkActions.selected(count, allMatching));
      }
      expect(DEFAULT_BULK_ACTIONS_LABELS.confirmTitle("Archive", count)).toBe(EN.bulkActions.confirmTitle("Archive", count));
      expect(DEFAULT_BULK_ACTIONS_LABELS.applied("Archive", count)).toBe(EN.bulkActions.applied("Archive", count));
    }
    for (const count of [1, 2, 1234]) expect(own.pageSelected(count)).toBe(EN.rowSelection.pageSelected(count));
    const bulk = DEFAULT_BULK_ACTIONS_LABELS;
    expect(stringsOf(bulk)).toStrictEqual(stringsOf(EN.bulkActions));
    expect(bulk.running("Archive")).toBe(EN.bulkActions.running("Archive"));
    expect(bulk.confirm("Archive")).toBe(EN.bulkActions.confirm("Archive"));
    expect(bulk.rejected("Archive", "locked")).toBe(EN.bulkActions.rejected("Archive", "locked"));
    expect(bulk.issueRows(["a", "b"])).toBe(EN.bulkActions.issueRows(["a", "b"]));
    expect(bulk.conflict("Archive")).toBe(EN.bulkActions.conflict("Archive"));
  });

  it("row actions, expanding, details and the side sheet", () => {
    const actions = DEFAULT_ROW_ACTIONS_LABELS;
    expect(stringsOf(actions)).toStrictEqual(stringsOf(EN.rowActions));
    expect(actions.menu("INV-1")).toBe(EN.rowActions.menu("INV-1"));
    expect(actions.applied("Archive", "INV-1")).toBe(EN.rowActions.applied("Archive", "INV-1"));
    expect(actions.rejected("Archive", "INV-1", "locked")).toBe(EN.rowActions.rejected("Archive", "INV-1", "locked"));
    expect(actions.conflict("Archive", "INV-1")).toBe(EN.rowActions.conflict("Archive", "INV-1"));
    expect(actions.failed("Archive", "INV-1")).toBe(EN.rowActions.failed("Archive", "INV-1"));
    expect(stringsOf(DEFAULT_EXPANDING_LABELS)).toStrictEqual(stringsOf(EN.expanding));
    expect(DEFAULT_EXPANDING_LABELS.expand("North")).toBe(EN.expanding.expand("North"));
    expect(DEFAULT_EXPANDING_LABELS.position(2, 1, 3)).toBe(EN.expanding.position(2, 1, 3));
    expect(DEFAULT_EXPANDING_LABELS.loadingChildren("North")).toBe(EN.expanding.loadingChildren("North"));
    expect(DEFAULT_EXPANDING_LABELS.childrenFailed("North")).toBe(EN.expanding.childrenFailed("North"));
    expect(DEFAULT_EXPANDING_LABELS.retryChildren("North")).toBe(EN.expanding.retryChildren("North"));
    expect(DEFAULT_EXPANDING_LABELS.contextRow).toBe(EN.expanding.contextRow);
    expect(stringsOf(DEFAULT_DETAIL_PANEL_LABELS)).toStrictEqual(stringsOf(EN.detailPanel));
    expect(DEFAULT_DETAIL_PANEL_LABELS.toggle("INV-1")).toBe(EN.detailPanel.toggle("INV-1"));
    expect(DEFAULT_DETAIL_PANEL_LABELS.region("INV-1")).toBe(EN.detailPanel.region("INV-1"));
    expect(DEFAULT_DETAIL_PANEL_LABELS.close("INV-1")).toBe(EN.detailPanel.close("INV-1"));
    expect(stringsOf(DEFAULT_SIDE_SHEET_LABELS)).toStrictEqual(stringsOf(EN.sideSheet));
    expect(DEFAULT_SIDE_SHEET_LABELS.open("INV-1")).toBe(EN.sideSheet.open("INV-1"));
  });

  it("row pinning, reorder, drafts, commands and status", () => {
    const pinning = DEFAULT_ROW_PINNING_LABELS;
    expect(stringsOf(pinning)).toStrictEqual(stringsOf(EN.rowPinning));
    for (const pinned of PIN_PLACES) {
      expect(pinning.menu("INV-1", pinned)).toBe(EN.rowPinning.menu("INV-1", pinned));
      expect(pinning.pinned("INV-1", pinned)).toBe(EN.rowPinning.pinned("INV-1", pinned));
    }
    const reorder = DEFAULT_ROW_REORDER_LABELS;
    expect(stringsOf(reorder)).toStrictEqual(stringsOf(EN.rowReorder));
    expect(reorder.handle("A")).toBe(EN.rowReorder.handle("A"));
    expect(reorder.moveUp("A")).toBe(EN.rowReorder.moveUp("A"));
    expect(reorder.moveDown("A")).toBe(EN.rowReorder.moveDown("A"));
    expect(reorder.pickedUp("A")).toBe(EN.rowReorder.pickedUp("A"));
    expect(reorder.movedOver("A", "B")).toBe(EN.rowReorder.movedOver("A", "B"));
    expect(reorder.movedOutside("A")).toBe(EN.rowReorder.movedOutside("A"));
    expect(reorder.dropped("A", "B")).toBe(EN.rowReorder.dropped("A", "B"));
    expect(reorder.droppedOutside("A")).toBe(EN.rowReorder.droppedOutside("A"));
    expect(reorder.cancelled("A")).toBe(EN.rowReorder.cancelled("A"));
    expect(reorder.moved("A", "B")).toBe(EN.rowReorder.moved("A", "B"));
    expect(reorder.moved("A", null)).toBe(EN.rowReorder.moved("A", null));
    expect(reorder.rejected("A", "locked")).toBe(EN.rowReorder.rejected("A", "locked"));
    expect(reorder.conflict("A")).toBe(EN.rowReorder.conflict("A"));
    expect(reorder.failed("A")).toBe(EN.rowReorder.failed("A"));
    const drafts = DEFAULT_DRAFT_ROWS_LABELS;
    expect(stringsOf(drafts)).toStrictEqual(stringsOf(EN.draftRows));
    expect(drafts.draft(2)).toBe(EN.draftRows.draft(2));
    expect(drafts.saved(2)).toBe(EN.draftRows.saved(2));
    expect(drafts.discarded(2)).toBe(EN.draftRows.discarded(2));
    expect(drafts.rejected("taken")).toBe(EN.draftRows.rejected("taken"));
    const commands = DEFAULT_ROW_COMMANDS_LABELS;
    expect(stringsOf(commands)).toStrictEqual(stringsOf(EN.rowCommands));
    for (const word of ROW_WORDS) {
      expect(commands[word]("INV-1")).toBe(EN.rowCommands[word]("INV-1"));
    }
    expect(commands.rejected("locked")).toBe(EN.rowCommands.rejected("locked"));
    expect(DEFAULT_ROW_STATUS_LABELS).toStrictEqual(EN.rowStatus);
  });

  it("cell editing and its validation problems", () => {
    const own = DEFAULT_EDITING_LABELS;
    const pack = EN.editing;
    expect(stringsOf(own)).toStrictEqual(stringsOf(pack));
    expect(stringsOf(own.problem)).toStrictEqual(stringsOf(pack.problem));
    expect(own.editor("Qty", "PO-1")).toBe(pack.editor("Qty", "PO-1"));
    expect(own.edit("Qty")).toBe(pack.edit("Qty"));
    expect(own.rejected("Qty", "PO-1", "locked")).toBe(pack.rejected("Qty", "PO-1", "locked"));
    for (const say of EDIT_WORDS) expect(own[say]("Qty", "PO-1")).toBe(pack[say]("Qty", "PO-1"));
    for (const count of COUNTS) {
      for (const say of EDIT_PROBLEMS) expect(own.problem[say](count)).toBe(pack.problem[say](count));
    }
  });
});

describe("the analytics features' English defaults are the English pack", () => {
  it("aggregation, totals and the analytics panels", () => {
    expect(stringsOf(DEFAULT_AGGREGATION_LABELS)).toStrictEqual(stringsOf(EN.aggregation));
    expect(DEFAULT_AGGREGATION_LABELS.aggregators).toStrictEqual(EN.aggregation.aggregators);
    expect(DEFAULT_AGGREGATION_LABELS.aggregateOf("Sum", "Amount")).toBe(EN.aggregation.aggregateOf("Sum", "Amount"));
    expect(stringsOf(DEFAULT_TOTALS_LABELS)).toStrictEqual(stringsOf(EN.totals));
    expect(DEFAULT_TOTALS_LABELS.subtotal("North")).toBe(EN.totals.subtotal("North"));
    expect(stringsOf(DEFAULT_ANALYTICS_LABELS)).toStrictEqual(stringsOf(EN.analytics));
    expect(DEFAULT_ANALYTICS_LABELS.chartTitle("Sum of Amount", "Region")).toBe(
      EN.analytics.chartTitle("Sum of Amount", "Region"),
    );
  });

  it("grouping", () => {
    const own = DEFAULT_GROUPING_LABELS;
    expect(stringsOf(own)).toStrictEqual(stringsOf(EN.grouping));
    expect(own.operators).toStrictEqual(EN.grouping.operators);
    for (const columns of [[], ["Region"], ["Region", "Product"]]) {
      expect(own.groupedBy(columns)).toBe(EN.grouping.groupedBy(columns));
      expect(own.announceGrouping(columns)).toBe(EN.grouping.announceGrouping(columns));
    }
    for (const word of ["removeLevel", "moveEarlier", "moveLater", "levelOrder"] satisfies readonly (keyof GroupingLabels)[]) {
      expect(own[word]("Region")).toBe(EN.grouping[word]("Region"));
    }
    expect(own.aggregateDescending("Sum")).toBe(EN.grouping.aggregateDescending("Sum"));
    expect(own.aggregateAscending("Sum")).toBe(EN.grouping.aggregateAscending("Sum"));
    expect(own.expandGroup("North")).toBe(EN.grouping.expandGroup("North"));
    expect(own.collapseGroup("North")).toBe(EN.grouping.collapseGroup("North"));
    expect(own.groupName("Region", "North")).toBe(EN.grouping.groupName("Region", "North"));
    expect(own.removeFilter("Sum > 100")).toBe(EN.grouping.removeFilter("Sum > 100"));
    for (const count of COUNTS) {
      expect(own.rowCount(count)).toBe(EN.grouping.rowCount(count));
      expect(own.hiddenGroups(count, 1234)).toBe(EN.grouping.hiddenGroups(count, 1234));
      expect(own.hiddenGroups(1, count)).toBe(EN.grouping.hiddenGroups(1, count));
      expect(own.showMore(count, 1234)).toBe(EN.grouping.showMore(count, 1234));
    }
  });

  it("pivot", () => {
    const own = DEFAULT_PIVOT_LABELS;
    expect(stringsOf(own)).toStrictEqual(stringsOf(EN.pivot));
    expect(own.operators).toStrictEqual(EN.pivot.operators);
    for (const word of [
      "remove",
      "moveEarlier",
      "moveLater",
      "order",
      "expand",
      "collapse",
    ] satisfies readonly (keyof PivotLabels)[]) {
      expect(own[word]("Region")).toBe(EN.pivot[word]("Region"));
    }
    expect(own.valueDescending("Sum")).toBe(EN.pivot.valueDescending("Sum"));
    expect(own.valueAscending("Sum")).toBe(EN.pivot.valueAscending("Sum"));
    expect(own.removeFilter("Sum > 100")).toBe(EN.pivot.removeFilter("Sum > 100"));
    for (const count of COUNTS) {
      expect(own.otherColumns(count)).toBe(EN.pivot.otherColumns(count));
      expect(own.truncated(20, 64, count)).toBe(EN.pivot.truncated(20, 64, count));
      expect(own.serverTruncated(count)).toBe(EN.pivot.serverTruncated(count));
      expect(own.hiddenByFilters(count)).toBe(EN.pivot.hiddenByFilters(count));
    }
    for (const rows of [[], ["Region"], ["Region", "Product"]]) {
      for (const columns of [[], ["Year"]]) expect(own.caption(rows, columns)).toBe(EN.pivot.caption(rows, columns));
    }
  });
});

const REFUSALS: readonly WorkbookCellRefusal[] = ["read-only", "too-long", "not-a-number", "not-a-boolean", "not-a-date"];
const ERROR_REASONS: readonly FormulaErrorReason[] = [
  "syntax",
  "too-long",
  "too-deep",
  "divide-by-zero",
  "missing-reference",
  "off-grid",
  "unknown-sheet",
  "unknown-function",
  "unknown-name",
  "wrong-type",
  "range-in-value-position",
  "argument-count",
  "number-out-of-range",
  "range-too-large",
  "step-limit",
  "function-failed",
  "cycle",
  "literal",
];
const AMOUNT: WorkbookColumn = { id: "amount", label: "Amount", type: "number", readOnly: false, formulas: true, format: null };

describe("the Spreadsheet's English defaults are the English pack", () => {
  it("its tools, status and announcements", () => {
    const own = DEFAULT_SPREADSHEET_LABELS;
    const en = EN.spreadsheet;
    expect(stringsOf(own)).toStrictEqual(stringsOf(en));
    for (const word of [
      "sheetActions",
      "nameDefined",
      "sheetAdded",
      "sheetRemoved",
      "sheetRenamed",
    ] satisfies readonly (keyof SpreadsheetLabels)[]) {
      expect(own[word]("Budget")).toBe(en[word]("Budget"));
    }
    expect(own.cellEditor("B2")).toBe(en.cellEditor("B2"));
    expect(own.edited("B2")).toBe(en.edited("B2"));
    expect(own.issueRejected("locked")).toBe(en.issueRejected("locked"));
    expect(own.pasteWithKeys("Ctrl+V")).toBe(en.pasteWithKeys("Ctrl+V"));
    expect(own.copyWithKeys("Ctrl+C")).toBe(en.copyWithKeys("Ctrl+C"));
    expect(own.unknownReference("Q0")).toBe(en.unknownReference("Q0"));
    for (const count of COUNTS) {
      for (const word of [
        "issueConflict",
        "pasteChanges",
        "pasteFailures",
        "pasteUnchanged",
        "pasted",
        "cleared",
        "filled",
        "pasteTooLarge",
      ] satisfies readonly (keyof SpreadsheetLabels)[]) {
        expect(own[word](count)).toBe(en[word](count));
      }
      expect(own.pasteClipped(count, 1)).toBe(en.pasteClipped(count, 1));
      expect(own.pasteClipped(1, count)).toBe(en.pasteClipped(1, count));
    }
    for (const messages of [[], ["Amount needs a number."], ["Amount needs a number.", "Item is too long."]]) {
      expect(own.multiEditRefused(messages)).toBe(en.multiEditRefused(messages));
    }
  });

  it("its validation refusals and formula errors", () => {
    for (const code of REFUSALS) {
      expect(DEFAULT_SPREADSHEET_LABELS.refusal(code, AMOUNT)).toBe(EN.spreadsheet.refusal(code, AMOUNT));
    }
    for (const reason of ERROR_REASONS) {
      expect(DEFAULT_SPREADSHEET_LABELS.errorReason(reason)).toBe(EN.spreadsheet.errorReason(reason));
    }
  });

  it("its sort, filter and row count for a sheet the server fills", () => {
    const own = DEFAULT_SPREADSHEET_LABELS;
    const en = EN.spreadsheet;
    for (const numeric of [true, false]) {
      for (const direction of ["asc", "desc"] satisfies readonly ("asc" | "desc")[]) {
        expect(own.sortChoice("Amount", direction, numeric)).toBe(en.sortChoice("Amount", direction, numeric));
      }
    }
    for (const operator of ["contains", "eq", "gt", "lt"] satisfies readonly ("contains" | "eq" | "gt" | "lt")[]) {
      expect(own.operatorLabel(operator)).toBe(en.operatorLabel(operator));
    }
    for (const message of ["", null, "offline"]) expect(own.rowsFailed(message)).toBe(en.rowsFailed(message));
    for (const [shown, total] of [
      [1, 1],
      [8, null],
      [1000, 1000],
      [1000, 2345],
    ] satisfies readonly (readonly [number, number | null])[]) {
      expect(own.rowsShown(shown, total)).toBe(en.rowsShown(shown, total));
    }
    expect(en.rowsShown(1000, 2345)).toBe("The first 1,000 rows of 2,345");
  });

  it.each(TRANSLATED)("%s says the sheet's sort, filter and row count in its own words", (language) => {
    const words = UI_KIT_LANGUAGE_PACKS[language].dataGrid.spreadsheet;
    expect(words.sortChoice("Amount", "asc", true)).toContain("Amount");
    expect(words.sortChoice("Amount", "desc", true)).not.toBe(EN.spreadsheet.sortChoice("Amount", "desc", true));
    expect(words.sortChoice("Item", "asc", false)).not.toBe(EN.spreadsheet.sortChoice("Item", "asc", false));
    expect(words.sortChoice("Item", "desc", false)).not.toBe(EN.spreadsheet.sortChoice("Item", "desc", false));
    expect(words.operatorLabel("gt")).not.toBe(EN.spreadsheet.operatorLabel("gt"));
    expect(words.rowsFailed("offline")).toContain("offline");
    expect(words.rowsFailed("")).not.toBe(EN.spreadsheet.rowsFailed(""));
    expect(words.rowsShown(1000, 2345)).toContain("2,345");
    expect(words.rowsShown(8, null)).not.toBe(EN.spreadsheet.rowsShown(8, null));
  });

  it.each(TRANSLATED)("%s gives every refusal and formula error in its own words", (language) => {
    const words = UI_KIT_LANGUAGE_PACKS[language].dataGrid.spreadsheet;
    for (const code of REFUSALS) {
      expect(words.refusal(code, AMOUNT)).toContain("Amount");
      expect(words.refusal(code, AMOUNT)).not.toBe(EN.spreadsheet.refusal(code, AMOUNT));
    }
    for (const reason of ERROR_REASONS) expect(words.errorReason(reason)).not.toBe(EN.spreadsheet.errorReason(reason));
  });
});

describe("the data grid's words in every language", () => {
  it("count by each language's rules and write numbers the Malaysian way", () => {
    expect(EN.rowSelection.selectAllMatching(1234)).toBe("Select all 1,234 matching rows");
    expect(EN.bulkActions.confirmTitle("Archive", 1234)).toBe("Archive 1,234 rows?");
    expect(EN.bulkActions.selected(3, false)).toBe("3 selected");
    expect(UI_KIT_LANGUAGE_PACKS.ms.dataGrid.rowSelection.selectedCount(1234)).toBe("1,234 baris dipilih");
    expect(UI_KIT_LANGUAGE_PACKS["zh-Hans"].dataGrid.rowSelection.selectedCount(1234)).toBe("已选择 1,234 行");
    expect(UI_KIT_LANGUAGE_PACKS.ta.dataGrid.rowSelection.selectedCount(1)).toBe("1 வரிசை தேர்ந்தெடுக்கப்பட்டது");
    expect(UI_KIT_LANGUAGE_PACKS.ta.dataGrid.rowSelection.selectedCount(1234)).toBe("1,234 வரிசைகள் தேர்ந்தெடுக்கப்பட்டன");
    expect(UI_KIT_LANGUAGE_PACKS.ms.dataGrid.bulkActions.confirmTitle("Arkibkan", 1234)).toBe("Arkibkan 1,234 baris?");
    expect(UI_KIT_LANGUAGE_PACKS["zh-Hans"].dataGrid.bulkActions.confirmTitle("归档", 1234)).toBe("要归档 1,234 行吗？");
  });

  it.each(TRANSLATED)("%s says the grid's announcements in its own words", (language) => {
    const pack = UI_KIT_LANGUAGE_PACKS[language].dataGrid;
    const said = [
      pack.sorting.sorted("Nama", "asc", 2, 3),
      pack.rowSelection.selectedCount(3),
      pack.bulkActions.applied("Arkib", 12),
      pack.globalSearch.matches(0),
      pack.grid.loading,
      pack.grid.error,
      pack.filterBuilder.trigger(2),
      pack.filterBuilder.operatorName("lt", "date"),
      pack.filterChips.remove("Status"),
      pack.quickFilters.full,
      pack.savedViews.applied("Kewangan"),
      pack.savedFilters.errors["store-failed"],
      pack.exporting.done("pesanan.csv", 3),
      pack.importing.progress({ phase: "validating", done: 3, total: 10 }),
      pack.importReport.title,
      pack.editing.saved("Qty", "PO-1"),
      pack.editing.problem.tooPrecise(2),
    ];
    const english = [
      EN.sorting.sorted("Nama", "asc", 2, 3),
      EN.rowSelection.selectedCount(3),
      EN.bulkActions.applied("Arkib", 12),
      EN.globalSearch.matches(0),
      EN.grid.loading,
      EN.grid.error,
      EN.filterBuilder.trigger(2),
      EN.filterBuilder.operatorName("lt", "date"),
      EN.filterChips.remove("Status"),
      EN.quickFilters.full,
      EN.savedViews.applied("Kewangan"),
      EN.savedFilters.errors["store-failed"],
      EN.exporting.done("pesanan.csv", 3),
      EN.importing.progress({ phase: "validating", done: 3, total: 10 }),
      EN.importReport.title,
      EN.editing.saved("Qty", "PO-1"),
      EN.editing.problem.tooPrecise(2),
    ];
    said.forEach((text: string, index: number): void => {
      expect(text).not.toBe(english.at(index));
      expect(text).not.toMatch(/[{}]/u);
    });
  });
});
