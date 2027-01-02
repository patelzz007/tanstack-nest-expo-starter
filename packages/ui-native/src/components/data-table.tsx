// A complete records table, the web kit's `DataTable` for a phone, over a server (#51: sorting, filtering, search,
// paging and counting always run on the server, on every platform). Its rows come from a `GridQueryPort`: each sort,
// filter, search and page is a `GridQuery` the port answers with a page. Around that: choice filters with their
// counts (a facet port), row and bulk actions, a selection of picked rows or of every matching row, export (through
// the consumer's server export), column visibility and pinning, in-place edits (through a command port), reordering,
// cards in place of rows, numbered pages or an infinite list, virtualised rows, and loading, refreshing, empty and
// error states that screen readers hear — each switched on by a prop.
//
// Columns are the native kit's own small shape (`DataTableColumn`: an id, a header, the value the table sorts,
// searches, filters and exports, and an optional cell drawing), turned into TanStack columns inside, so the
// component keeps its row type through `React.memo`. What the web and native tables share (copy, preferences,
// column ids, selection config, export documents) lives in @repo/ui-kit-logic.
//
// On a phone the table scrolls sideways; pinned columns stay put at its start. With `renderCard` each row is a
// card instead (`DataTableCard` draws the usual one). Every control is a native one: filters, the columns menu,
// export and the page size open the kit's menus; row actions sit behind a ⋯ button; a sortable header is a button
// that says how it is sorted; selection is the kit's Checkbox; a reorder handle has move actions.
//
// **Design:** this file is the public façade and the thin view. The model (shapes, styles, readers), the
// engine and control hooks, the rows, the body and the chrome live in `internal/data-table/`, one concern per file
// (Single Responsibility); `useDataTable` composes them (Facade), and the view lays the strips out in a fixed order.
// Every public name is re-exported here, so no consumer import moves.

import type { RowData } from "@tanstack/react-table";
import * as React from "react";
import { View, type ViewInstance } from "react-native";

import { DataTableBody } from "../internal/data-table/data-table-body";
import {
  DataTableFooter,
  DataTableHeading,
  DataTableSearchField,
  DataTableSelectionBar,
  DataTableBulkConfirmation,
  DataTableLoadMore,
  DataTableNotice,
  DataTableToolbar,
} from "../internal/data-table/data-table-chrome";
import { dataTableVariants, type DataTableProps } from "../internal/data-table/data-table-model";
import { useDataTable } from "../internal/data-table/use-data-table";
import { cn } from "../lib/cn";

export {
  dataTableBodyVariants,
  dataTableCellVariants,
  dataTableFeatures,
  dataTableHeaderRowVariants,
  dataTableRowVariants,
  dataTableUtilityCellVariants,
  dataTableVariants,
  type DataTableAction,
  type DataTableBoundAction,
  type DataTableColumn,
  type DataTableColumnWidth,
  type DataTableEmptyState,
  type DataTableFilter,
  type DataTableProps,
  type DataTableServerExport,
  type DataTableServerExportAnswer,
  type DataTableServerExportRequest,
} from "../internal/data-table/data-table-model";
export type { DataTablePaging } from "../lib/data-table-query";

/** `accessibilityState` while a newer page is on its way. */
const BUSY = { busy: true };

type DataTableComponent = <TData extends RowData>(
  props: DataTableProps<TData> & React.RefAttributes<ViewInstance>,
) => React.ReactNode;

/** The table's view: heading, search, toolbar, selection bar, body and footer, each drawn only when switched on. */
const DataTableBase = React.forwardRef<ViewInstance, DataTableProps<RowData>>(function DataTable(props, ref): React.JSX.Element {
  const {
    options,
    labels,
    engine,
    checkbox,
    rows,
    filters,
    selection,
    paging,
    reorder,
    layout,
    exportFormats,
    handleExport,
    notices,
    rowContext,
    headerContext,
  } = useDataTable(props);
  const { virtualizeRows, className, testID } = options;
  const { status, error, retry } = engine.page;
  const hasRows = rows.pageRows.length > 0;
  const showSelectionBar = checkbox.enableBulkSelection && rows.selectedCount !== 0;
  const showFooter = status !== "loading" && hasRows && options.paging === "pages" && !virtualizeRows;
  return (
    <View
      ref={ref}
      testID={testID}
      accessibilityState={status === "refreshing" ? BUSY : undefined}
      className={cn(dataTableVariants(), className)}
    >
      <DataTableHeading title={options.title} description={options.description} />
      <DataTableSearchField
        enabled={options.searchable}
        searchText={engine.search.searchText}
        onChange={engine.search.setSearchText}
        labels={labels}
      />
      <DataTableToolbar
        filters={options.filters}
        filterValueOf={filters.filterValueOf}
        onFilterChange={filters.handleFilterChange}
        facetCounts={filters.facetCounts}
        enableColumnVisibility={options.enableColumnVisibility}
        enableColumnPinning={options.enableColumnPinning}
        columns={layout.allColumns}
        headers={engine.columns.headers}
        exportFormats={exportFormats}
        onExport={handleExport}
        toolbarContent={options.toolbarContent}
        labels={labels}
      />
      <DataTableNotice
        loadError={status === "error" && hasRows ? error : null}
        onRetry={retry}
        notice={notices.notice}
        onDismiss={notices.dismiss}
        labels={labels}
      />
      <DataTableSelectionBar
        visible={showSelectionBar}
        allMatching={rows.selection.kind === "all-matching"}
        selectedCount={rows.selectedCount}
        totalCount={rows.totalCount}
        pageRowCount={rows.pageRows.length}
        allPageSelected={rows.allPageSelected}
        bulkActions={checkbox.bulkActions}
        onRunBulkAction={selection.runBulkAction}
        onSelectEveryRow={selection.selectEveryRow}
        onClearSelection={selection.clearSelection}
        labels={labels}
      />
      <DataTableBody
        options={options}
        labels={labels}
        pageRows={rows.pageRows}
        isFiltered={filters.isFiltered}
        clearFilters={filters.clearFilters}
        rowContext={rowContext}
        headerContext={headerContext}
        layout={layout}
        reorder={reorder}
        status={status}
        error={error}
        onRetry={retry}
        onEndReached={paging.loadMore}
      />
      <DataTableFooter
        visible={showFooter}
        pageIndex={rows.pageIndex}
        pageSize={rows.pageSize}
        pageCount={rows.pageCount}
        totalCount={rows.totalCount}
        pageSizeItems={paging.pageSizeItems}
        onPageSize={paging.handlePageSize}
        onPageChange={paging.handlePageChange}
        isRefetching={status === "refreshing"}
        labels={labels}
      />
      <DataTableLoadMore
        visible={options.paging === "infinite" && hasRows}
        shownCount={rows.pageRows.length}
        totalCount={rows.totalCount}
        hasMore={paging.hasMore}
        loadingMore={status === "refreshing"}
        onLoadMore={paging.loadMore}
        labels={labels}
      />
      <DataTableBulkConfirmation
        pending={selection.pendingBulkAction}
        totalCount={rows.totalCount}
        onConfirm={selection.confirmBulkAction}
        onCancel={selection.cancelBulkAction}
        labels={labels}
      />
    </View>
  );
});

/** The table, generic over its rows. */
export const DataTable: DataTableComponent = React.memo(DataTableBase);
