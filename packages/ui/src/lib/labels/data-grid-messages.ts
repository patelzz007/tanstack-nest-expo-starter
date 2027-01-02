// ============================================
// data-grid-messages.ts - The data grid's copy, from each catalogue's `dataGrid` block
// ============================================
// The same binding for every language (#51, plan 12.4): plain strings as they are, each label that takes values a
// function formatting its ICU message. Counts go through plurals (`{count, plural, one {# row} other {# rows}}`), so
// each language counts by its own rules and writes the number by Malaysian conventions (`1,234`). A label whose
// value may be unknown (`null` when a server does not count) or that takes a choice has a group of messages, one per
// case. Lists of names are joined with the language's `listSeparator`.

import { GRID_FILTER_MAX_CHILDREN, GRID_FILTER_MAX_CONDITIONS, GRID_FILTER_MAX_DEPTH } from "@repo/contracts";
import type { MessageValues } from "@repo/ui-kit-logic";

import type { EditingLabels } from "../../internal/data-grid/features/editing/editing-labels";
import type { ExportingLabels } from "../../internal/data-grid/features/exporting/exporting-labels";
import type { FilterBuilderLabels } from "../../internal/data-grid/features/filter-builder/filter-builder-labels";
import type { FilterChipsLabels } from "../../internal/data-grid/features/filter-builder/filter-chips-labels";
import type { FilterBuilderOperator } from "../../internal/data-grid/features/filter-builder/filter-draft";
import type { ImportingLabels } from "../../internal/data-grid/features/importing/importing-labels";
import type { GridRowPinPosition } from "../../internal/data-grid/features/row-pinning/row-pinning-labels";
import type { SpreadsheetLabels } from "../../internal/data-grid/features/spreadsheet/spreadsheet-labels";
import type { DataGridLabels } from "../../internal/data-grid/grid-labels";
import type { RefusalsLabels } from "../../internal/data-grid/refusals/refusal-reason";
import type ENGLISH_MESSAGES from "./messages/en.json";

/** One language's `dataGrid` block: English's shape. */
export type DataGridMessages = (typeof ENGLISH_MESSAGES)["dataGrid"];

/** Formats one message of the language at hand. */
export type DataGridMessageFormatter = (message: string, values?: MessageValues) => string;

/** A row's pin place as a `select` keyword: `top`, `bottom` or `none`. */
function pinKeyword(pinned: GridRowPinPosition): string {
  return pinned === false ? "none" : pinned;
}

/** The Spreadsheet's words, its validation refusals and its formula errors among them. */
function bindSpreadsheetLabels(m: DataGridMessages["spreadsheet"], t: DataGridMessageFormatter): SpreadsheetLabels {
  const { refusal, errorReasons, sortChoices, filterOperators, rowsFailed, rowsShown, ...words } = m;
  return {
    ...words,
    sheetActions: (name) => t(m.sheetActions, { name }),
    cellEditor: (address) => t(m.cellEditor, { address }),
    issueRejected: (reason) => t(m.issueRejected, { reason }),
    issueConflict: (count) => t(m.issueConflict, { count }),
    pasteChanges: (count) => t(m.pasteChanges, { count }),
    pasteFailures: (count) => t(m.pasteFailures, { count }),
    pasteUnchanged: (count) => t(m.pasteUnchanged, { count }),
    pasteClipped: (rows, columns) => t(m.pasteClipped, { rows, columns }),
    pasted: (count) => t(m.pasted, { count }),
    cleared: (count) => t(m.cleared, { count }),
    filled: (count) => t(m.filled, { count }),
    edited: (address) => t(m.edited, { address }),
    pasteTooLarge: (limit) => t(m.pasteTooLarge, { limit }),
    pasteWithKeys: (shortcut) => t(m.pasteWithKeys, { shortcut }),
    copyWithKeys: (shortcut) => t(m.copyWithKeys, { shortcut }),
    unknownReference: (text) => t(m.unknownReference, { text }),
    nameDefined: (name) => t(m.nameDefined, { name }),
    sheetAdded: (name) => t(m.sheetAdded, { name }),
    sheetRemoved: (name) => t(m.sheetRemoved, { name }),
    sheetRenamed: (name) => t(m.sheetRenamed, { name }),
    multiEditRefused: (messages) => t(m.multiEditRefused, { count: messages.length, first: messages.at(0) ?? "" }),
    refusal: (code, column) => t(refusal[code], { column: column.label }),
    errorReason: (reason) => errorReasons[reason],
    sortChoice: (header, direction, numeric) =>
      t(
        numeric
          ? direction === "asc"
            ? sortChoices.numberAsc
            : sortChoices.numberDesc
          : direction === "asc"
            ? sortChoices.textAsc
            : sortChoices.textDesc,
        { header },
      ),
    operatorLabel: (operator) => filterOperators[operator],
    rowsFailed: (message) => (message === null || message === "" ? rowsFailed.plain : t(rowsFailed.withReason, { message })),
    rowsShown: (shown, total) =>
      total === null || total <= shown ? t(rowsShown.all, { shown }) : t(rowsShown.first, { shown, total }),
  };
}

/** The filter builder's words: its operators by kind, its problems and its limits. */
function bindFilterBuilderLabels(m: DataGridMessages["filterBuilder"], t: DataGridMessageFormatter): FilterBuilderLabels {
  const { combinatorNames, operators, dateOperators, problems, ...words } = m;
  /** Comparisons read as days for date columns; the other operators read the same for every kind. */
  const dated: Partial<Record<FilterBuilderOperator, string>> = dateOperators;
  return {
    ...words,
    trigger: (count) => t(m.trigger, { count }),
    combinatorName: (combinator) => combinatorNames[combinator],
    operatorName: (operator, kind) => (kind === "date" ? dated[operator] : undefined) ?? operators[operator],
    kept: (field) => t(m.kept, { field }),
    groupFull: t(m.groupFull, { max: GRID_FILTER_MAX_CHILDREN }),
    filterFull: t(m.filterFull, { max: GRID_FILTER_MAX_CONDITIONS }),
    tooDeep: t(m.tooDeep, { max: GRID_FILTER_MAX_DEPTH }),
    problem: (problem) => problems[problem],
    needsAttention: (count) => t(m.needsAttention, { count }),
  };
}

/** The chips' words: an operator reads as the builder names it, but a day range as "is between". */
function bindFilterChipsLabels(
  m: DataGridMessages["filterChips"],
  builder: FilterBuilderLabels,
  t: DataGridMessageFormatter,
  list: (names: readonly string[]) => string,
): FilterChipsLabels {
  const { days, ...words } = m;
  return {
    ...words,
    search: (search) => t(m.search, { search }),
    operatorName: (operator, kind) => (operator === "days" ? days : builder.operatorName(operator, kind)),
    range: (from, to) => t(m.range, { from, to }),
    list,
    text: (text) => t(m.text, { text }),
    remove: (chip) => t(m.remove, { chip }),
  };
}

/** The export menu's words: each format's name, and the counts a server may not know. */
function bindExportingLabels(m: DataGridMessages["exporting"], t: DataGridMessageFormatter): ExportingLabels {
  const { formats, selected, allMatching, done, ...words } = m;
  return {
    ...words,
    format: (format) => formats[format],
    title: (format) => t(m.title, { format: formats[format] }),
    currentPage: (count) => t(m.currentPage, { count }),
    selected: (count) => (count === null ? selected.uncounted : t(selected.counted, { count })),
    allMatching: (count) => (count === null ? allMatching.uncounted : t(allMatching.counted, { count })),
    visibleColumns: (count) => t(m.visibleColumns, { count }),
    allColumns: (count) => t(m.allColumns, { count }),
    done: (fileName, rowCount) =>
      rowCount === null ? t(done.uncounted, { fileName }) : t(done.counted, { fileName, count: rowCount }),
  };
}

/** The import dialog's words: its phases, its counts and a problem's row. */
function bindImportingLabels(m: DataGridMessages["importing"], t: DataGridMessageFormatter): ImportingLabels {
  const { phases, progress, errorRow, ...words } = m;
  return {
    ...words,
    limits: (formats, maxRows) => t(m.limits, { formats, maxRows }),
    reading: (fileName) => t(m.reading, { fileName }),
    progress: ({ phase, done, total }) =>
      total === null
        ? t(progress.uncounted, { phase: phases[phase] })
        : t(progress.counted, { phase: phases[phase], done, total }),
    previewTitle: (fileName, rows) => t(m.previewTitle, { fileName, rows }),
    sampleCaption: (shown, rows) => t(m.sampleCaption, { shown, rows }),
    run: (rows) => t(m.run, { rows }),
    committed: (count) => t(m.committed, { count }),
    skipped: (count) => t(m.skipped, { count }),
    rejected: (count) => t(m.rejected, { count }),
    errorRow: (row, field, message) =>
      field === null ? t(errorRow.withoutField, { row, message }) : t(errorRow.withField, { row, field, message }),
    moreErrors: (count) => t(m.moreErrors, { count }),
  };
}

/** Cell editing's labels, from its catalogue block. */
function bindEditingLabels(m: DataGridMessages["editing"], t: DataGridMessageFormatter, refusals: RefusalsLabels): EditingLabels {
  const p = m.problem;
  return {
    ...m,
    refusals,
    editor: (column, row) => t(m.editor, { column, row }),
    edit: (column) => t(m.edit, { column }),
    editing: (column, row) => t(m.editing, { column, row }),
    saved: (column, row) => t(m.saved, { column, row }),
    rejected: (column, row, reason) => t(m.rejected, { column, row, reason }),
    conflict: (column, row) => t(m.conflict, { column, row }),
    unavailable: (column, row) => t(m.unavailable, { column, row }),
    undone: (column, row) => t(m.undone, { column, row }),
    redone: (column, row) => t(m.redone, { column, row }),
    undoStep: (column, row) => t(m.undoStep, { column, row }),
    redoStep: (column, row) => t(m.redoStep, { column, row }),
    problem: {
      ...p,
      tooPrecise: (places) => t(p.tooPrecise, { places }),
      tooSmall: (minimum) => t(p.tooSmall, { minimum }),
      tooSmallExclusive: (minimum) => t(p.tooSmallExclusive, { minimum }),
      tooBig: (maximum) => t(p.tooBig, { maximum }),
      tooBigExclusive: (maximum) => t(p.tooBigExclusive, { maximum }),
      tooShort: (minimum) => t(p.tooShort, { minimum }),
      tooLong: (maximum) => t(p.tooLong, { maximum }),
      tooFew: (minimum) => t(p.tooFew, { minimum }),
      tooMany: (maximum) => t(p.tooMany, { maximum }),
    },
  };
}

/** The data grid's labels in one language, from its catalogue block. */
export function bindDataGridLabels(m: DataGridMessages, t: DataGridMessageFormatter, listSeparator: string): DataGridLabels {
  /** Names in a list, in the language's way of listing them. */
  const list = (names: readonly string[]): string => names.join(listSeparator);
  const { thenSeparator, ...grouping } = m.grouping;
  const filterBuilder = bindFilterBuilderLabels(m.filterBuilder, t);
  // Why the server refused a change, as each feature that sends one says it.
  const refusals: RefusalsLabels = {
    unreadableMatch: (column) => t(m.refusals.unreadableMatch, { column }),
    rowGone: m.refusals.rowGone,
  };
  return {
    grid: {
      ...m.grid,
      columnMenu: (column) => t(m.grid.columnMenu, { column }),
    },
    sorting: {
      ...m.sorting,
      priority: (priority, count) => t(m.sorting.priority, { priority, count }),
      sorted: (label, direction, priority, count) => t(m.sorting.sorted, { label, direction, priority, count }),
      cleared: (label) => t(m.sorting.cleared, { label }),
    },
    filtering: {
      ...m.filtering,
      filterBy: (column) => t(m.filtering.filterBy, { column }),
      clearFilter: (column) => t(m.filtering.clearFilter, { column }),
      optionCount: (label, count) => t(m.filtering.optionCount, { label, count }),
      selected: (count) => t(m.filtering.selected, { count }),
      results: (count) => (count === null ? m.filtering.results.uncounted : t(m.filtering.results.counted, { count })),
    },
    filterBuilder,
    filterChips: bindFilterChipsLabels(m.filterChips, filterBuilder, t, list),
    quickFilters: m.quickFilters,
    savedViews: {
      ...m.savedViews,
      triggerWithView: (name) => t(m.savedViews.triggerWithView, { name }),
      update: (name) => t(m.savedViews.update, { name }),
      rename: (name) => t(m.savedViews.rename, { name }),
      duplicate: (name) => t(m.savedViews.duplicate, { name }),
      setDefault: (name) => t(m.savedViews.setDefault, { name }),
      clearDefault: (name) => t(m.savedViews.clearDefault, { name }),
      delete: (name) => t(m.savedViews.delete, { name }),
      copyName: (name) => t(m.savedViews.copyName, { name }),
      deleteTitle: (name) => t(m.savedViews.deleteTitle, { name }),
      applied: (name) => t(m.savedViews.applied, { name }),
      saved: (name) => t(m.savedViews.saved, { name }),
      deleted: (name) => t(m.savedViews.deleted, { name }),
    },
    exporting: bindExportingLabels(m.exporting, t),
    importing: bindImportingLabels(m.importing, t),
    importReport: m.importReport,
    savedFilters: {
      ...m.savedFilters,
      rename: (name) => t(m.savedFilters.rename, { name }),
      delete: (name) => t(m.savedFilters.delete, { name }),
      deleteTitle: (name) => t(m.savedFilters.deleteTitle, { name }),
      applied: (name) => t(m.savedFilters.applied, { name }),
      saved: (name) => t(m.savedFilters.saved, { name }),
      deleted: (name) => t(m.savedFilters.deleted, { name }),
      alreadySaved: (name) => t(m.savedFilters.alreadySaved, { name }),
    },
    globalSearch: {
      ...m.globalSearch,
      matches: (count) => t(m.globalSearch.matches, { count }),
      cleared: (count) => (count === null ? m.globalSearch.cleared.uncounted : t(m.globalSearch.cleared.counted, { count })),
    },
    pagination: {
      ...m.pagination,
      range: (from, to, total) =>
        total === null ? t(m.pagination.range.uncounted, { from, to }) : t(m.pagination.range.counted, { from, to, total }),
      pageRows: (count) => t(m.pagination.pageRows, { count }),
      page: (page, pageCount) =>
        pageCount === null ? t(m.pagination.page.uncounted, { page }) : t(m.pagination.page.counted, { page, pageCount }),
      rows: (from, to) => t(m.pagination.rows, { from, to }),
      pageSizeChanged: (pageSize) => t(m.pagination.pageSizeChanged, { pageSize }),
    },
    infiniteScroll: {
      ...m.infiniteScroll,
      allLoaded: (count) => t(m.infiniteScroll.allLoaded, { count }),
      loaded: (added) => t(m.infiniteScroll.loaded, { added }),
    },
    mobileCards: {
      showMore: (count) => t(m.mobileCards.showMore, { count }),
      shown: (shown, total) => t(m.mobileCards.shown, { shown, total }),
    },
    columnVisibility: {
      ...m.columnVisibility,
      shown: (label) => t(m.columnVisibility.shown, { label }),
      hidden: (label) => t(m.columnVisibility.hidden, { label }),
    },
    columnSizing: {
      ...m.columnSizing,
      resizeHandle: (column) => t(m.columnSizing.resizeHandle, { column }),
      width: (pixels) => t(m.columnSizing.width, { pixels }),
      readout: (pixels) => t(m.columnSizing.readout, { pixels }),
      heading: (pixels) => t(m.columnSizing.heading, { pixels }),
      setWidthTitle: (column) => t(m.columnSizing.setWidthTitle, { column }),
      setWidthHint: (min, max) => t(m.columnSizing.setWidthHint, { min, max }),
      resized: (column, pixels) => t(m.columnSizing.resized, { column, pixels }),
      autoSizedAll: (count) => t(m.columnSizing.autoSizedAll, { count }),
      wasReset: (column, pixels) => t(m.columnSizing.wasReset, { column, pixels }),
    },
    columnPinning: {
      ...m.columnPinning,
      pinned: (column, side) => t(m.columnPinning.pinned, { column, side }),
      unpinned: (column) => t(m.columnPinning.unpinned, { column }),
    },
    columnGroups: {
      collapse: (group) => t(m.columnGroups.collapse, { group }),
      expand: (group) => t(m.columnGroups.expand, { group }),
      collapsed: (group) => t(m.columnGroups.collapsed, { group }),
      expanded: (group) => t(m.columnGroups.expanded, { group }),
    },
    columnOrdering: {
      ...m.columnOrdering,
      drag: (label) => t(m.columnOrdering.drag, { label }),
      moveUp: (label) => t(m.columnOrdering.moveUp, { label }),
      moveDown: (label) => t(m.columnOrdering.moveDown, { label }),
      moved: (label, position, count) => t(m.columnOrdering.moved, { label, position, count }),
      pickedUp: (label, position, count) => t(m.columnOrdering.pickedUp, { label, position, count }),
      over: (label, position, count) => t(m.columnOrdering.over, { label, position, count }),
      cancelled: (label, position, count) => t(m.columnOrdering.cancelled, { label, position, count }),
      unchanged: (label) => t(m.columnOrdering.unchanged, { label }),
    },
    columnLayout: {
      ...m.columnLayout,
      applied: (label) => t(m.columnLayout.applied, { label }),
    },
    density: {
      ...m.density,
      changed: (name) => t(m.density.changed, { name }),
    },
    rowSelection: {
      ...m.rowSelection,
      selectRow: (row) => t(m.rowSelection.selectRow, { row }),
      pageSelected: (count) => t(m.rowSelection.pageSelected, { count }),
      selectAllMatching: (total) =>
        total === null ? m.rowSelection.selectAllMatching.uncounted : t(m.rowSelection.selectAllMatching.counted, { total }),
      allMatchingSelected: (count, excluded) =>
        count === null
          ? t(m.rowSelection.allMatchingSelected.uncounted, { excluded })
          : t(m.rowSelection.allMatchingSelected.counted, { count, excluded }),
      selectedCount: (count) =>
        count === null ? m.rowSelection.selectedCount.uncounted : t(m.rowSelection.selectedCount.counted, { count }),
    },
    bulkActions: {
      ...m.bulkActions,
      refusals,
      selected: (count, allMatching) => {
        if (count === null) return m.bulkActions.selected.uncounted;
        return t(allMatching ? m.bulkActions.selected.allCounted : m.bulkActions.selected.counted, { count });
      },
      running: (action) => t(m.bulkActions.running, { action }),
      confirmTitle: (action, count) =>
        count === null
          ? t(m.bulkActions.confirmTitle.uncounted, { action })
          : t(m.bulkActions.confirmTitle.counted, { action, count }),
      confirm: (action) => t(m.bulkActions.confirm, { action }),
      applied: (action, count) =>
        count === null ? t(m.bulkActions.applied.uncounted, { action }) : t(m.bulkActions.applied.counted, { action, count }),
      rejected: (action, reason) => t(m.bulkActions.rejected, { action, reason }),
      issueRows: (rowIds) => t(m.bulkActions.issueRows, { rows: rowIds.join(", ") }),
      conflict: (action) => t(m.bulkActions.conflict, { action }),
    },
    rowActions: {
      ...m.rowActions,
      refusals,
      menu: (row) => t(m.rowActions.menu, { row }),
      applied: (action, row) => t(m.rowActions.applied, { action, row }),
      rejected: (action, row, reason) => t(m.rowActions.rejected, { action, row, reason }),
      conflict: (action, row) => t(m.rowActions.conflict, { action, row }),
      failed: (action, row) => t(m.rowActions.failed, { action, row }),
    },
    expanding: {
      ...m.expanding,
      expand: (row) => t(m.expanding.expand, { row }),
      position: (level, posInSet, setSize) => t(m.expanding.position, { level, posInSet, setSize }),
      loadingChildren: (row) => t(m.expanding.loadingChildren, { row }),
      childrenFailed: (row) => t(m.expanding.childrenFailed, { row }),
      retryChildren: (row) => t(m.expanding.retryChildren, { row }),
    },
    detailPanel: {
      ...m.detailPanel,
      toggle: (row) => t(m.detailPanel.toggle, { row }),
      region: (row) => t(m.detailPanel.region, { row }),
      close: (row) => t(m.detailPanel.close, { row }),
    },
    sideSheet: {
      ...m.sideSheet,
      open: (row) => t(m.sideSheet.open, { row }),
    },
    rowPinning: {
      ...m.rowPinning,
      menu: (row, pinned) => t(m.rowPinning.menu, { row, pinned: pinKeyword(pinned) }),
      pinned: (row, pinned) => t(m.rowPinning.pinned, { row, pinned: pinKeyword(pinned) }),
    },
    rowReorder: {
      ...m.rowReorder,
      refusals,
      handle: (row) => t(m.rowReorder.handle, { row }),
      moveUp: (row) => t(m.rowReorder.moveUp, { row }),
      moveDown: (row) => t(m.rowReorder.moveDown, { row }),
      pickedUp: (row) => t(m.rowReorder.pickedUp, { row }),
      movedOver: (row, over) => t(m.rowReorder.movedOver, { row, over }),
      movedOutside: (row) => t(m.rowReorder.movedOutside, { row }),
      dropped: (row, over) => t(m.rowReorder.dropped, { row, over }),
      droppedOutside: (row) => t(m.rowReorder.droppedOutside, { row }),
      cancelled: (row) => t(m.rowReorder.cancelled, { row }),
      moved: (row, before) =>
        before === null ? t(m.rowReorder.moved.toEnd, { row }) : t(m.rowReorder.moved.before, { row, before }),
      rejected: (row, reason) => t(m.rowReorder.rejected, { row, reason }),
      conflict: (row) => t(m.rowReorder.conflict, { row }),
      failed: (row) => t(m.rowReorder.failed, { row }),
    },
    draftRows: {
      ...m.draftRows,
      refusals,
      draft: (number) => t(m.draftRows.draft, { number }),
      saved: (number) => t(m.draftRows.saved, { number }),
      discarded: (number) => t(m.draftRows.discarded, { number }),
      rejected: (reason) => t(m.draftRows.rejected, { reason }),
    },
    rowCommands: {
      ...m.rowCommands,
      refusals,
      menu: (row) => t(m.rowCommands.menu, { row }),
      confirmTitle: (row) => t(m.rowCommands.confirmTitle, { row }),
      duplicated: (row) => t(m.rowCommands.duplicated, { row }),
      deleted: (row) => t(m.rowCommands.deleted, { row }),
      restored: (row) => t(m.rowCommands.restored, { row }),
      softDeleted: (row) => t(m.rowCommands.softDeleted, { row }),
      rejected: (reason) => t(m.rowCommands.rejected, { reason }),
    },
    rowStatus: m.rowStatus,
    editing: bindEditingLabels(m.editing, t, refusals),
    aggregation: {
      ...m.aggregation,
      aggregateOf: (aggregator, column) => t(m.aggregation.aggregateOf, { aggregator, column }),
    },
    grouping: {
      ...grouping,
      groupedBy: (columns) => t(m.grouping.groupedBy, { columns: list(columns) }),
      removeLevel: (column) => t(m.grouping.removeLevel, { column }),
      moveEarlier: (column) => t(m.grouping.moveEarlier, { column }),
      moveLater: (column) => t(m.grouping.moveLater, { column }),
      levelOrder: (column) => t(m.grouping.levelOrder, { column }),
      aggregateDescending: (aggregate) => t(m.grouping.aggregateDescending, { aggregate }),
      aggregateAscending: (aggregate) => t(m.grouping.aggregateAscending, { aggregate }),
      expandGroup: (group) => t(m.grouping.expandGroup, { group }),
      collapseGroup: (group) => t(m.grouping.collapseGroup, { group }),
      groupName: (column, key) => t(m.grouping.groupName, { column, key }),
      rowCount: (count) => t(m.grouping.rowCount, { count }),
      removeFilter: (filter) => t(m.grouping.removeFilter, { filter }),
      hiddenGroups: (groups, rows) => t(m.grouping.hiddenGroups, { groups, rows }),
      selectGroup: (group) => t(m.grouping.selectGroup, { group }),
      showMore: (shown, total) => t(m.grouping.showMore, { shown, total }),
      announceGrouping: (columns) =>
        t(m.grouping.announceGrouping, { count: columns.length, columns: columns.join(thenSeparator) }),
    },
    totals: {
      ...m.totals,
      subtotal: (group) => t(m.totals.subtotal, { group }),
    },
    pivot: {
      ...m.pivot,
      remove: (name) => t(m.pivot.remove, { name }),
      moveEarlier: (name) => t(m.pivot.moveEarlier, { name }),
      moveLater: (name) => t(m.pivot.moveLater, { name }),
      order: (name) => t(m.pivot.order, { name }),
      valueDescending: (aggregate) => t(m.pivot.valueDescending, { aggregate }),
      valueAscending: (aggregate) => t(m.pivot.valueAscending, { aggregate }),
      expand: (name) => t(m.pivot.expand, { name }),
      collapse: (name) => t(m.pivot.collapse, { name }),
      otherColumns: (count) => t(m.pivot.otherColumns, { count }),
      truncated: (shown, total, hiddenRecords) => t(m.pivot.truncated, { shown, total, hiddenRecords }),
      serverTruncated: (groups) => t(m.pivot.serverTruncated, { groups }),
      removeFilter: (filter) => t(m.pivot.removeFilter, { filter }),
      hiddenByFilters: (count) => t(m.pivot.hiddenByFilters, { count }),
      caption: (rows, columns) =>
        t(m.pivot.caption, { rowCount: rows.length, rows: list(rows), columnCount: columns.length, columns: list(columns) }),
    },
    analytics: {
      ...m.analytics,
      chartTitle: (aggregate, level) => t(m.analytics.chartTitle, { aggregate, level }),
    },
    spreadsheet: bindSpreadsheetLabels(m.spreadsheet, t),
  };
}
