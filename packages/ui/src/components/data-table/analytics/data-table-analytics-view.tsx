"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// The analytics view of a DataTable (Phase 0 answer 1: analytics are DataTable features, not a separate DataGrid).
// DataTable renders it in place of its plain body when an analytics feature is on. It draws the grouped rows, group
// rows with counts and subtotals, subtotal rows and the grand-total row from one group tree, and the toolbar that
// changes the grouping (#51, round 2):
//
// - The tree comes from a server through the `GridAnalyticsPort` (`analyticsSource`), which filters, searches, sorts,
//   groups and aggregates, or, for rows in memory, from the domain's `groupRows` over the table's rows. One tree, one
//   renderer.
// - The head is the plain table's own: sorting (by a level's field, or by a measure's column for its groups'
//   aggregates, with Shift for several), column sizing and the column menu. The sort is the grid's one `sorting` slice,
//   so it is in the address and in saved views the same way.
// - Selection ticks records, whole groups (tri-state) or everything; a group's tick reaches every record it matches on
//   the server, loaded or not, and the bulk bar acts on that by query.
// - It is a treegrid: rows say their level and groups whether they are open; changes are said through the grid's one
//   live region, and rows glide and fade as groups sort, open and close.

import type { GridMatch } from "@repo/contracts";
import {
  ALL_GROUPS_COLLAPSED,
  ALL_GROUPS_EXPANDED,
  analyticsLines,
  analyticsSelectionKey,
  groupExpansionPredicate,
  iso4217CurrencyMinorUnitLookup,
  levelGroupSorts,
  localAnalyticsTree,
  readAnalyticsTree,
  toggleGroupExpansion,
  topAnalyticsGroups,
  type AnalyticsSortMeasure,
  type AnalyticsTree,
  type GridAnalyticsPort,
  type GridWarnings,
} from "@repo/ui-kit-logic";
import { Button } from "@repo/ui/components/button";
import { Checkbox } from "@repo/ui/components/checkbox";
import { useDataTableCellFormat } from "@repo/ui/components/data-table-cells/shared/cell-format-context";
import { Skeleton } from "@repo/ui/components/skeleton";
import { TableBody, TableCell, TableFooter, TableRow } from "@repo/ui/components/table";
import {
  gridErrorMessage,
  hasTableFeature,
  type GridFeatureConfig,
  type GridSlots,
  type GridTableFeatures,
  type GridView,
} from "@repo/ui/internal/data-grid";
import type { AnalyticsAggregation } from "@repo/ui/internal/data-grid/features/aggregation/aggregation";
import { DEFAULT_AGGREGATION_LABELS } from "@repo/ui/internal/data-grid/features/aggregation/aggregation-labels";
import type {
  DataTableAnalyticsProps,
  GroupFilterState,
  GroupingLevelState,
} from "@repo/ui/internal/data-grid/features/analytics/analytics-state";
import { readCell } from "@repo/ui/internal/data-grid/features/analytics/cell-values";
import type { AnalyticsData } from "@repo/ui/internal/data-grid/features/analytics/use-analytics-data";
import type { BulkActionsConfig } from "@repo/ui/internal/data-grid/features/bulk-actions/bulk-actions-config";
import {
  columnLabel,
  useGroupedModel,
  type AppliedGroupLevel,
  type AppliedMeasure,
  type GridRow,
} from "@repo/ui/internal/data-grid/features/analytics/use-grouped-model";
import { useConditionalStyles } from "@repo/ui/internal/data-grid/features/conditional-formatting/use-conditional-styles";
import { DEFAULT_GROUPING_LABELS } from "@repo/ui/internal/data-grid/features/grouping/grouping-labels";
import { ROW_SELECTION_COLUMN_ID } from "@repo/ui/internal/data-grid/features/row-selection/row-selection";
import { DEFAULT_ROW_SELECTION_LABELS } from "@repo/ui/internal/data-grid/features/row-selection/row-selection-labels";
import { DEFAULT_TOTALS_LABELS } from "@repo/ui/internal/data-grid/features/totals/totals";
import type { AnalyticsSourceResult } from "@repo/ui/internal/data-grid/source/use-analytics-source";
import { cn } from "@repo/ui/lib/utils";
import { type Column, type ReactTable, type RowData } from "@tanstack/react-table";
import * as React from "react";
import { z } from "zod";

import { DataTableBulkBar } from "../actions/data-table-bulk-bar";
import { columnName, DataTableGroupBy } from "../grouping/data-table-group-by";
import { useRowMotion } from "../motion/use-row-motion";
import { DataTablePivotView } from "../pivot/data-table-pivot-view";
import { DataTableViewSwitch } from "../pivot/data-table-view-switch";
import { DataTableSelectAllContext } from "../selection/data-table-select-checkbox";
import {
  type GridPinnedEdges,
  TABLE_COLUMN_BORDER_CLASS,
  TOOLBAR_CLASS,
  TOOLBAR_END_CLASS,
  TOOLBAR_START_CLASS,
  VIEWPORT_CLASS,
} from "../table/data-table-cells";
import { DataTableColGroup, displayedLeafColumns } from "../table/data-table-colgroup";
import { DataTableHead } from "../table/data-table-head";
import { type AggregateCellsContext, GroupToggle, MoreRow, RecordRow, SummaryRow } from "./analytics-rows";
import { localGroupCondition, ownLevelSort, type ShownGroup, type ViewLine, viewLines } from "./analytics-view-lines";
import { chartPanelModel } from "./chart-points";
import { DataTableChartPanel } from "./data-table-chart-panel";
import { DataTableKpiStrip } from "./data-table-kpi-strip";
import { groupName, keyText } from "./group-names";
import { analyticsBulkView, useAnalyticsSelection, type AnalyticsSelectionHandle } from "./use-analytics-selection";

/** The props of {@link DataTableAnalyticsView}. */
export interface DataTableAnalyticsViewProps<TData extends RowData> extends DataTableAnalyticsProps {
  readonly table: ReactTable<GridTableFeatures, TData>;
  /** The grid as its parts see it: the table and the shared runtime. */
  readonly view: GridView<TData>;
  /** The features' slots, for the head's sort buttons, resize handles and column menu. */
  readonly slots: readonly GridSlots[];
  readonly edges: GridPinnedEdges | null;
  /** The display position (from 1) of each visible leaf column, by id. */
  readonly columnIndex: ReadonlyMap<string, number>;
  readonly config: Partial<GridFeatureConfig>;
  readonly warnings: GridWarnings;
  /** The analytics state, and the request of the grouped view (DataTable's `analyticsData` hook). */
  readonly analytics: AnalyticsData;
  /** The server's answer to that request, when there is a source. */
  readonly load: AnalyticsSourceResult<TData>;
  /** The server that groups the records; without one, the table's rows are grouped in memory. */
  readonly analyticsSource?: GridAnalyticsPort<TData> | undefined;
  readonly caption?: React.ReactNode;
  readonly "aria-label"?: string;
  readonly emptyMessage?: React.ReactNode;
  readonly className?: string;
  /** Bounds the table's height: the rows scroll in a viewport under a sticky header and grand total. */
  readonly maxHeight?: number | string;
  /** The toolbar controls of the table's features (search, filters, export), drawn above the view as DataTable draws them. */
  readonly featureToolbar?: DataTableFeatureToolbar;
  /** A divider between every column, in the grouped table and the pivot (DataTable's `hasBorder`). */
  readonly hasBorder?: boolean;
}

/** The nodes of the features' `toolbarStart` and `toolbarEnd` slots. */
export interface DataTableFeatureToolbar {
  readonly start: readonly React.ReactNode[];
  readonly end: readonly React.ReactNode[];
}

/** The features' toolbar, or nothing when no feature has a control there. */
function FeatureToolbar({ toolbar }: { readonly toolbar: DataTableFeatureToolbar | undefined }): React.ReactNode {
  if (toolbar === undefined || toolbar.start.length + toolbar.end.length === 0) return null;
  return (
    <div data-slot="data-table-toolbar" className={TOOLBAR_CLASS}>
      <div data-slot="data-table-toolbar-start" className={TOOLBAR_START_CLASS}>
        {toolbar.start}
      </div>
      <div data-slot="data-table-toolbar-end" className={TOOLBAR_END_CLASS}>
        {toolbar.end}
      </div>
    </div>
  );
}

/** The fields of the levels, as the memo's key holds them. */
const FieldsSchema = z.array(z.string());

/** The condition that names a group of the table's rows. */
const tableRowCondition = localGroupCondition(readCell);

/** The columns a person may group by: the grouping feature's list, or every column. */
function groupableColumns<TData extends RowData>(
  table: ReactTable<GridTableFeatures, TData>,
  allowed: readonly string[] | null,
): { readonly id: string; readonly label: string }[] {
  const columns = table.getAllLeafColumns().filter((column) => column.id !== ROW_SELECTION_COLUMN_ID);
  const chosen =
    allowed === null
      ? columns
      : allowed.flatMap((id: string): Column<GridTableFeatures, TData>[] => columns.filter((column) => column.id === id));
  return chosen.map((column: Column<GridTableFeatures, TData>) => ({ id: column.id, label: columnLabel(column) }));
}

/** The measures as a level's order reads them. */
function sortMeasuresOf(measures: readonly AppliedMeasure[]): AnalyticsSortMeasure[] {
  return measures.map((measure: AppliedMeasure): AnalyticsSortMeasure => ({
    id: measure.columnId,
    field: measure.columnId,
    aggregations: measure.aggregations.map((aggregation: AnalyticsAggregation): string => aggregation.request.aggregator),
  }));
}

/** A group's checkbox: every record it matches, some (a dash), or none. */
function GroupCheckbox({
  selection,
  group,
  label,
}: {
  readonly selection: AnalyticsSelectionHandle;
  readonly group: ShownGroup;
  readonly label: string;
}): React.JSX.Element {
  const check = selection.checkOf(group.path);
  return (
    <Checkbox
      data-slot="data-table-group-checkbox"
      aria-label={label}
      checked={check === "checked"}
      indeterminate={check === "mixed"}
      onCheckedChange={(): void => selection.toggleGroup(group)}
    />
  );
}

/** The analytics view: the toolbar, the grouped body with its subtotals, and the grand-total row. */
export function DataTableAnalyticsView<TData extends RowData>(props: DataTableAnalyticsViewProps<TData>): React.JSX.Element {
  const { table, view, slots, edges, columnIndex, config, warnings, analytics, load } = props;
  const { caption, "aria-label": ariaLabel, emptyMessage, className, maxHeight } = props;
  const { runtime } = view;
  const onServer = props.analyticsSource !== undefined;
  const bounded = maxHeight !== undefined;
  const { region, density } = useDataTableCellFormat();
  const { state, update } = analytics.handle;
  // Whether the view just changed from its switch: the next view's switch takes focus over (#51, 12.3).
  const switchFocus = React.useRef(false);
  const tableRef = React.useRef<HTMLTableElement | null>(null);
  const viewportRef = React.useRef<HTMLDivElement | null>(null);
  const placement = config.totals?.subtotals ?? "header";
  const subtotalRows = placement === "row" || placement === "both";
  const model = useGroupedModel({ table, config, state, subtotalRows, warnings, onServer });
  const styles = useConditionalStyles(table, config, warnings);

  const groupingLabels = config.grouping?.labels ?? DEFAULT_GROUPING_LABELS;
  const aggregationLabels = config.aggregation?.labels ?? DEFAULT_AGGREGATION_LABELS;
  const totalsLabels = config.totals?.labels ?? DEFAULT_TOTALS_LABELS;
  const selectionConfig = config.rowSelection;
  // Named by its type, so the bulk-actions feature's config key is known to any program that reaches this view.
  const bulkConfig: BulkActionsConfig | undefined = config.bulkActions;
  const selectionLabels = selectionConfig?.labels ?? DEFAULT_ROW_SELECTION_LABELS;
  const shownColumns = displayedLeafColumns(table);
  const select = selectionConfig?.mode === "multiple" && shownColumns.some((column) => column.id === ROW_SELECTION_COLUMN_ID);
  const columns = shownColumns.filter((column) => column.id !== ROW_SELECTION_COLUMN_ID);
  const measures = new Map(model.measures.map((measure: AppliedMeasure) => [measure.columnId, measure]));
  const context: AggregateCellsContext<TData> = {
    columns,
    measures,
    labels: aggregationLabels,
    locale: region.locale,
    density,
    select,
  };
  const headerSubtotals = placement === "header" || placement === "both";
  const grouped = model.levels.length > 0;
  const showGrandTotal = (config.totals?.grandTotal ?? false) && model.measures.length > 0;
  const match: GridMatch = { filter: runtime.query.filter, search: runtime.query.search };
  const levelFields = model.levels.map((level: AppliedGroupLevel): string => level.columnId);

  // The tree: the server's answer, or the rows in memory grouped by the domain, each level in the sorting's order.
  const answer = load.answer?.kind === "groups" ? load.answer : null;
  const fieldsKey = JSON.stringify(analytics.fields);
  const serverTree = React.useMemo(
    (): AnalyticsTree<TData> | null =>
      answer === null
        ? null
        : readAnalyticsTree(answer, FieldsSchema.parse(JSON.parse(fieldsKey)), iso4217CurrencyMinorUnitLookup),
    [answer, fieldsKey],
  );
  const rows = table.getPrePaginatedRowModel().rows;
  const sortMeasures = sortMeasuresOf(model.measures);
  const sorts = model.levels.map((level: AppliedGroupLevel) => {
    const own = ownLevelSort(
      state.grouping.find((candidate: GroupingLevelState): boolean => candidate.column === level.columnId),
      sortMeasures,
    );
    return levelGroupSorts({ field: level.columnId, sort: own }, runtime.query.sorting, sortMeasures);
  });
  const localTree: AnalyticsTree<GridRow<TData>> | null = onServer
    ? null
    : localAnalyticsTree(model.result, rows, {
        levels: model.levels.length,
        isExpanded: groupExpansionPredicate(state.groupExpansion),
        conditionOf: tableRowCondition,
        idField: "id",
        sorts,
        grandTotal: showGrandTotal,
      });
  const byOriginal = new Map(table.getCoreRowModel().rows.map((row: GridRow<TData>) => [row.original, row]));
  const options = { subtotals: subtotalRows };
  const lines: readonly ViewLine<GridRow<TData>>[] =
    localTree !== null
      ? viewLines(analyticsLines(localTree, options), (row: GridRow<TData>): GridRow<TData> => row)
      : serverTree === null
        ? []
        : viewLines(analyticsLines(serverTree, options), (row: TData): GridRow<TData> | undefined => byOriginal.get(row));
  const tree: Omit<AnalyticsTree<TData>, "children"> | null = localTree ?? serverTree;
  const topGroups: readonly ShownGroup[] =
    localTree !== null ? topAnalyticsGroups(localTree) : serverTree === null ? [] : topAnalyticsGroups(serverTree);
  const totalRows = tree?.rowCount ?? 0;

  const selection = useAnalyticsSelection({
    key: analyticsSelectionKey(match, levelFields),
    match,
    idField: tree?.idField ?? "id",
    runtime,
    selectedCount: (count: number): string => selectionLabels.selectedCount(count),
    tooComplex: groupingLabels.selectionTooComplex,
  });

  // Rows fade in, glide and fade out as the reader sorts, opens and closes groups; only the rows in view move.
  useRowMotion({ table: tableRef, viewport: viewportRef, windowed: false, moves: true });

  const groupable = groupableColumns(table, config.grouping?.columns ?? null);

  /** Changes the grouping levels and says so. */
  const changeLevels = (levels: readonly GroupingLevelState[]): void => {
    update("grouping", levels);
    runtime.announce(groupingLabels.announceGrouping(levels.map((level) => columnName(groupable, level.column))));
  };
  const changeFilters = (filters: readonly GroupFilterState[]): void => update("groupFilters", filters);
  const colSpan = columns.length + (select ? 1 : 0);

  /** One line of the body. */
  const renderLine = (line: ViewLine<GridRow<TData>>): React.JSX.Element => {
    switch (line.kind) {
      case "row": {
        const { row } = line;
        const selected = select ? selection.isRowSelected(row.id, line.path) : undefined;
        return (
          <RecordRow
            key={row.id}
            row={row}
            columns={columns}
            depth={line.depth}
            level={grouped ? line.depth + 1 : undefined}
            density={density}
            rowClassName={styles.rowClass(row)}
            cellClassName={(columnId: string) => styles.cellClass(row, columnId)}
            select={select}
            selected={grouped ? selected : undefined}
            leading={
              selectionConfig === undefined ? null : (
                <Checkbox
                  data-slot="data-table-row-checkbox"
                  aria-label={selectionLabels.selectRow(selectionConfig.rowLabel(row))}
                  checked={selected === true}
                  onCheckedChange={(): void => selection.toggleRow(row.id, line.path)}
                />
              )
            }
          />
        );
      }
      case "group": {
        const { group, expanded } = line;
        const name = groupName(group, model.levels, groupingLabels);
        return (
          <SummaryRow
            key={group.id}
            context={context}
            slot="data-table-group-row"
            depth={group.depth}
            level={group.depth + 1}
            entries={headerSubtotals ? group.aggregates : null}
            className="bg-muted/40"
            group={{ id: group.id, expanded }}
            leading={<GroupCheckbox selection={selection} group={group} label={groupingLabels.selectGroup(name)} />}
            header={
              <>
                <GroupToggle
                  expanded={expanded}
                  label={expanded ? groupingLabels.collapseGroup(name) : groupingLabels.expandGroup(name)}
                  onToggle={() => update("groupExpansion", (previous) => toggleGroupExpansion(previous, group.id))}
                />
                <span className="truncate">{name}</span>
                <span className="text-xs font-normal text-muted-foreground">{groupingLabels.rowCount(group.rowCount)}</span>
              </>
            }
          />
        );
      }
      case "subtotal": {
        const { group } = line;
        return (
          <SummaryRow
            key={`${group.id}-subtotal`}
            context={context}
            slot="data-table-subtotal-row"
            depth={group.depth}
            level={group.depth + 1}
            entries={group.aggregates}
            group={{ id: group.id, expanded: undefined }}
            header={<span className="truncate">{totalsLabels.subtotal(groupName(group, model.levels, groupingLabels))}</span>}
          />
        );
      }
      case "more":
        return (
          <MoreRow
            key={`${line.groupId}-more`}
            colSpan={colSpan}
            depth={line.depth}
            level={grouped ? line.depth + 1 : undefined}
            density={density}
            label={groupingLabels.showMore(line.shown, line.total)}
            onShowMore={(): void => analytics.showMore(line.groupId, line.shown)}
          />
        );
    }
  };

  const aggregates = model.measures.flatMap((measure: AppliedMeasure) =>
    measure.aggregations.map((aggregation) => ({
      column: measure.columnId,
      aggregator: aggregation.request.aggregator,
      label: aggregationLabels.aggregateOf(aggregation.label, measure.label),
    })),
  );
  const { hidden } = model.result;
  const { pivoting } = config;
  const viewSwitch =
    pivoting === undefined ? null : (
      <DataTableViewSwitch
        view={state.view}
        onViewChange={(next) => {
          if (next !== state.view) switchFocus.current = true;
          update("view", next);
        }}
        labels={pivoting.labels}
        focusOnMountRef={switchFocus}
      />
    );

  const panels = config.analytics;
  const kpiStrip =
    panels === undefined || props.kpis === undefined || props.kpis.length === 0 ? null : (
      <DataTableKpiStrip kpis={props.kpis} labels={panels.labels} region={region} />
    );

  if (pivoting !== undefined && state.view === "pivot") {
    return (
      <div data-slot="data-table-analytics" className={cn("flex min-w-0 flex-col gap-2", className)}>
        <FeatureToolbar toolbar={props.featureToolbar} />
        {kpiStrip}
        <DataTablePivotView
          table={table}
          config={config}
          pivoting={pivoting}
          pivot={state.pivot}
          onPivotChange={(pivot) => update("pivot", pivot)}
          source={props.pivotSource}
          warnings={warnings}
          locale={region.locale}
          density={density}
          toolbarStart={viewSwitch}
          caption={caption}
          runtime={runtime}
          hasBorder={props.hasBorder ?? false}
        />
      </div>
    );
  }

  const data = runtime.data;
  const loading = onServer && serverTree === null && (load.status === "loading" || load.status === "idle");
  const failed = onServer && load.status === "error";
  const rootCheck = selection.checkOf([]);
  const everything = (
    <Checkbox
      data-slot="data-table-select-everything"
      aria-label={groupingLabels.selectEverything}
      checked={rootCheck === "checked"}
      indeterminate={rootCheck === "mixed"}
      disabled={totalRows === 0}
      onCheckedChange={(): void => selection.toggleGroup({ path: [], conditions: [], rowCount: totalRows })}
    />
  );

  /** The body's rows: loading, failed, empty, or the lines. */
  const bodyRows = (): React.ReactNode => {
    if (loading) {
      return [0, 1, 2].map((index: number): React.JSX.Element => (
        <TableRow key={`loading-${String(index)}`} data-slot="data-table-loading-row" className="hover:bg-transparent">
          <TableCell colSpan={colSpan}>
            <Skeleton className="h-5 w-full" />
          </TableCell>
        </TableRow>
      ));
    }
    if (failed && serverTree === null) {
      return (
        <TableRow className="hover:bg-transparent">
          <TableCell colSpan={colSpan} className="h-24 text-center">
            <span role="alert" className="me-2 text-destructive">
              {gridErrorMessage(data, runtime.labels)}
            </span>
            <Button variant="outline" size="sm" onClick={data.retry}>
              {runtime.labels.retry}
            </Button>
          </TableCell>
        </TableRow>
      );
    }
    if (lines.length === 0) {
      return (
        <TableRow>
          <TableCell colSpan={colSpan} className="h-24 text-center text-muted-foreground">
            {emptyMessage ?? runtime.labels.empty}
          </TableCell>
        </TableRow>
      );
    }
    return lines.map(renderLine);
  };

  const sized = hasTableFeature(table, "columnSizingFeature");
  const busy = data.kind === "loading" || data.kind === "refreshing";
  const total = tree?.total ?? null;

  return (
    <div data-slot="data-table-analytics" className={cn("flex min-w-0 flex-col gap-2", className)}>
      <FeatureToolbar toolbar={props.featureToolbar} />
      {kpiStrip}
      {config.grouping?.control === true || viewSwitch !== null ? (
        <div data-slot="data-table-analytics-toolbar" className="flex flex-wrap items-center gap-2">
          {viewSwitch}
          {config.grouping?.control === true ? (
            <DataTableGroupBy
              columns={groupable}
              aggregates={aggregates}
              levels={state.grouping}
              onLevelsChange={changeLevels}
              filters={state.groupFilters}
              onFiltersChange={changeFilters}
              labels={groupingLabels}
            />
          ) : null}
          {grouped ? (
            <>
              <Button variant="ghost" size="sm" onClick={() => update("groupExpansion", ALL_GROUPS_EXPANDED)}>
                {groupingLabels.expandAll}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => update("groupExpansion", ALL_GROUPS_COLLAPSED)}>
                {groupingLabels.collapseAll}
              </Button>
            </>
          ) : null}
        </div>
      ) : null}
      {panels === undefined || panels.chart === null ? null : (
        <DataTableChartPanel
          {...chartPanelModel({
            chart: panels.chart,
            measures: model.measures,
            levels: model.levels,
            groups: topGroups,
            nameOf: (node) => keyText(node.key, groupingLabels),
            labels: panels.labels,
            aggregationLabels,
            locale: region.locale,
          })}
          initiallyOpen={panels.chart.initiallyOpen ?? false}
          labels={panels.labels}
        />
      )}
      {hidden.groups > 0 ? (
        <p role="note" data-slot="data-table-hidden-groups" className="text-sm text-muted-foreground">
          {groupingLabels.hiddenGroups(hidden.groups, hidden.rows)}
        </p>
      ) : null}
      {failed && serverTree !== null ? (
        <div
          data-slot="data-table-error"
          className="flex items-center justify-between gap-2 rounded-md border border-destructive/30 p-2 text-sm text-destructive"
        >
          <span>{gridErrorMessage(data, runtime.labels)}</span>
          <Button variant="outline" size="sm" onClick={data.retry}>
            {runtime.labels.retry}
          </Button>
        </div>
      ) : null}
      {bulkConfig === undefined ? null : (
        <DataTableBulkBar view={analyticsBulkView(view, selection)} config={bulkConfig} />
      )}
      {/* The one scroll container around the table, framed as the plain DataTable frames it; bounded, the rows
          scroll under the sticky header and grand total. */}
      <div
        ref={viewportRef}
        data-slot="data-table-viewport"
        className={VIEWPORT_CLASS}
        style={bounded ? { maxHeight } : undefined}
        tabIndex={bounded ? 0 : undefined}
      >
        <DataTableSelectAllContext value={select ? everything : null}>
          <table
            ref={tableRef}
            data-slot="data-table"
            role={grouped ? "treegrid" : undefined}
            aria-label={ariaLabel}
            aria-busy={busy || undefined}
            aria-multiselectable={grouped && select ? true : undefined}
            data-refreshing={data.kind === "refreshing" || undefined}
            style={sized ? { width: table.getTotalSize(), tableLayout: "fixed" } : undefined}
            className={cn(
              sized ? "min-w-full" : "w-full",
              "caption-bottom text-sm data-refreshing:[&>tbody]:opacity-70 motion-safe:[&>tbody]:transition-opacity motion-safe:[&>tbody]:duration-150",
              props.hasBorder === true && TABLE_COLUMN_BORDER_CLASS,
            )}
          >
            {caption === undefined ? null : <caption className="mt-4 text-sm text-muted-foreground">{caption}</caption>}
            <DataTableColGroup view={view} columnWindow={undefined} />
            <DataTableHead view={view} slots={slots} edges={edges} columnIndex={columnIndex} sticky={bounded} />
            <TableBody>{bodyRows()}</TableBody>
            {showGrandTotal && total !== null ? (
              <TableFooter
                // The kit footer is translucent (`bg-muted/50`); a row that rows scroll under must hide them.
                className={cn(
                  config.totals?.sticky === true && "sticky bottom-0 z-10",
                  (config.totals?.sticky === true || bounded) && "bg-muted",
                )}
              >
                <SummaryRow
                  context={context}
                  slot="data-table-total-row"
                  depth={0}
                  level={grouped ? 1 : undefined}
                  entries={total.aggregates}
                  header={
                    <>
                      <span>{totalsLabels.grandTotal}</span>
                      <span className="text-xs font-normal text-muted-foreground">{groupingLabels.rowCount(total.rowCount)}</span>
                    </>
                  }
                />
              </TableFooter>
            ) : null}
          </table>
        </DataTableSelectAllContext>
      </div>
    </div>
  );
}
