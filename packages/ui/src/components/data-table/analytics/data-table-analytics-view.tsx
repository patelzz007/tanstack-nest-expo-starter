"use client";

// The analytics view of a DataTable (Phase 0 answer 1: analytics are DataTable features, not a separate DataGrid).
// DataTable renders it in place of its plain body when an analytics feature is on. It draws the grouped rows, group
// rows with counts and subtotals, subtotal rows and the grand-total row from the domain's group tree, and the
// toolbar that changes the grouping. The rows are TanStack's row model, so sorting and filtering apply before
// grouping; each record's cells are rendered by its columns, exactly as the plain table renders them.

import {
  ALL_GROUPS_COLLAPSED,
  ALL_GROUPS_EXPANDED,
  toggleGroupExpansion,
  type GridWarnings,
  type GroupDisplayLine,
} from "@repo/ui-kit-logic";
import { Button } from "@repo/ui/components/button";
import { useDataTableCellFormat } from "@repo/ui/components/data-table-cells/shared/cell-format-context";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/components/table";
import type { GridFeatureConfig, GridTableFeatures } from "@repo/ui/internal/data-grid";
import { DEFAULT_AGGREGATION_LABELS } from "@repo/ui/internal/data-grid/features/aggregation/aggregation-labels";
import {
  useAnalyticsState,
  type DataTableAnalyticsProps,
  type GroupFilterState,
  type GroupingLevelState,
} from "@repo/ui/internal/data-grid/features/analytics/analytics-state";
import {
  columnLabel,
  useGroupedModel,
  type AppliedMeasure,
  type GridRow,
} from "@repo/ui/internal/data-grid/features/analytics/use-grouped-model";
import { useConditionalStyles } from "@repo/ui/internal/data-grid/features/conditional-formatting/use-conditional-styles";
import { DEFAULT_GROUPING_LABELS } from "@repo/ui/internal/data-grid/features/grouping/grouping-labels";
import { DEFAULT_TOTALS_LABELS } from "@repo/ui/internal/data-grid/features/totals/totals";
import { cn } from "@repo/ui/lib/utils";
import { type Column, flexRender, type Header, type HeaderGroup, type ReactTable, type RowData } from "@tanstack/react-table";
import * as React from "react";

import { columnName, DataTableGroupBy } from "../grouping/data-table-group-by";
import { DataTablePivotView } from "../pivot/data-table-pivot-view";
import { DataTableViewSwitch } from "../pivot/data-table-view-switch";
import { type AggregateCellsContext, alignClass, GroupToggle, RecordRow, SummaryRow } from "./analytics-rows";
import { chartPanelModel } from "./chart-points";
import { DataTableChartPanel } from "./data-table-chart-panel";
import { DataTableKpiStrip } from "./data-table-kpi-strip";
import { groupName, keyText } from "./group-names";

/** The props of {@link DataTableAnalyticsView}. */
export interface DataTableAnalyticsViewProps<TData extends RowData> extends DataTableAnalyticsProps {
  readonly table: ReactTable<GridTableFeatures, TData>;
  readonly config: Partial<GridFeatureConfig>;
  readonly warnings: GridWarnings;
  readonly caption?: React.ReactNode;
  readonly "aria-label"?: string;
  readonly emptyMessage?: React.ReactNode;
  readonly className?: string;
  /** Bounds the table's height: the rows scroll in a viewport under a sticky header and grand total. */
  readonly maxHeight?: number | string;
  /** The toolbar controls of the table's features (search, filters, export), drawn above the view as DataTable draws them. */
  readonly featureToolbar?: DataTableFeatureToolbar;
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
    <div data-slot="data-table-toolbar" className="flex flex-wrap items-center gap-2">
      <div className="flex flex-1 flex-wrap items-center gap-2">{toolbar.start}</div>
      <div className="flex flex-wrap items-center gap-2">{toolbar.end}</div>
    </div>
  );
}

/** Whether any analytics feature is on, so DataTable renders this view. */
export function hasAnalyticsFeatures(config: Partial<GridFeatureConfig>): boolean {
  return (
    config.grouping !== undefined ||
    config.aggregation !== undefined ||
    config.conditionalFormatting !== undefined ||
    config.pivoting !== undefined ||
    config.analytics !== undefined
  );
}

/** The columns a person may group by: the grouping feature's list, or every column. */
function groupableColumns<TData extends RowData>(
  table: ReactTable<GridTableFeatures, TData>,
  allowed: readonly string[] | null,
): { readonly id: string; readonly label: string }[] {
  const columns = table.getAllLeafColumns();
  const chosen =
    allowed === null
      ? columns
      : allowed.flatMap((id: string): Column<GridTableFeatures, TData>[] => columns.filter((column) => column.id === id));
  return chosen.map((column: Column<GridTableFeatures, TData>) => ({ id: column.id, label: columnLabel(column) }));
}

/** The header rows, as the plain DataTable draws them; `sticky` keeps them in view while a bounded body scrolls. */
function HeaderRows<TData extends RowData>({
  table,
  sticky,
}: {
  readonly table: ReactTable<GridTableFeatures, TData>;
  readonly sticky: boolean;
}): React.JSX.Element {
  return (
    <TableHeader className={sticky ? "sticky top-0 z-[2] bg-background" : undefined}>
      {table.getHeaderGroups().map((group: HeaderGroup<GridTableFeatures, TData>): React.JSX.Element => (
        <TableRow key={group.id}>
          {group.headers.map((header: Header<GridTableFeatures, TData>): React.JSX.Element => (
            <TableHead
              key={header.id}
              colSpan={header.colSpan}
              scope="col"
              className={alignClass(header.column.columnDef.meta?.align)}
            >
              {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
            </TableHead>
          ))}
        </TableRow>
      ))}
    </TableHeader>
  );
}

/** The analytics view: the toolbar, the grouped body with its subtotals, and the grand-total row. */
export function DataTableAnalyticsView<TData extends RowData>(props: DataTableAnalyticsViewProps<TData>): React.JSX.Element {
  const { table, config, warnings, caption, "aria-label": ariaLabel, emptyMessage = "No rows", className, maxHeight } = props;
  const bounded = maxHeight !== undefined;
  const { region, density } = useDataTableCellFormat();
  const { state, update } = useAnalyticsState(config, props);
  // Whether the view just changed from its switch: the next view's switch takes focus over (#51, 12.3).
  const switchFocus = React.useRef(false);
  const placement = config.totals?.subtotals ?? "header";
  const model = useGroupedModel({
    table,
    config,
    state,
    subtotalRows: placement === "row" || placement === "both",
    warnings,
  });
  const styles = useConditionalStyles(table, config, warnings);
  const [announcement, setAnnouncement] = React.useState("");

  const groupingLabels = config.grouping?.labels ?? DEFAULT_GROUPING_LABELS;
  const aggregationLabels = config.aggregation?.labels ?? DEFAULT_AGGREGATION_LABELS;
  const totalsLabels = config.totals?.labels ?? DEFAULT_TOTALS_LABELS;
  const columns = table.getAllLeafColumns();
  const measures = React.useMemo(
    (): ReadonlyMap<string, AppliedMeasure> =>
      new Map(model.measures.map((measure: AppliedMeasure) => [measure.columnId, measure])),
    [model.measures],
  );
  const context: AggregateCellsContext<TData> = { columns, measures, labels: aggregationLabels, locale: region.locale, density };
  const headerSubtotals = placement === "header" || placement === "both";
  const grouped = model.levels.length > 0;

  const groupable = groupableColumns(table, config.grouping?.columns ?? null);

  /** Changes the grouping levels and says so. */
  const changeLevels = (levels: readonly GroupingLevelState[]): void => {
    update("grouping", levels);
    setAnnouncement(groupingLabels.announceGrouping(levels.map((level) => columnName(groupable, level.column))));
  };
  const changeFilters = (filters: readonly GroupFilterState[]): void => update("groupFilters", filters);

  /** One line of the body. */
  const renderLine = (line: GroupDisplayLine<GridRow<TData>>): React.JSX.Element => {
    switch (line.kind) {
      case "row":
        return (
          <RecordRow
            key={line.row.id}
            row={line.row}
            depth={line.depth}
            density={density}
            rowClassName={styles.rowClass(line.row)}
            cellClassName={(columnId: string) => styles.cellClass(line.row, columnId)}
          />
        );
      case "group": {
        const { node, expanded } = line;
        const name = groupName(node, model.levels, groupingLabels);
        return (
          <SummaryRow
            key={node.id}
            context={context}
            slot="data-table-group-row"
            depth={node.depth}
            entries={headerSubtotals ? node.aggregates : null}
            className="bg-muted/40"
            group={{ level: node.depth + 1, id: node.id }}
            header={
              <>
                <GroupToggle
                  expanded={expanded}
                  label={expanded ? groupingLabels.collapseGroup(name) : groupingLabels.expandGroup(name)}
                  onToggle={() => update("groupExpansion", (previous) => toggleGroupExpansion(previous, node.id))}
                />
                <span className="truncate">{name}</span>
                <span className="text-xs font-normal text-muted-foreground">{groupingLabels.rowCount(node.rowCount)}</span>
              </>
            }
          />
        );
      }
      case "subtotal": {
        const { node } = line;
        return (
          <SummaryRow
            key={`${node.id}-subtotal`}
            context={context}
            slot="data-table-subtotal-row"
            depth={node.depth}
            entries={node.aggregates}
            group={{ level: node.depth + 1, id: node.id }}
            header={<span className="truncate">{totalsLabels.subtotal(groupName(node, model.levels, groupingLabels))}</span>}
          />
        );
      }
    }
  };

  const showGrandTotal = (config.totals?.grandTotal ?? false) && model.measures.length > 0;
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
        onViewChange={(view) => {
          if (view !== state.view) switchFocus.current = true;
          update("view", view);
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
        />
      </div>
    );
  }

  const body = (
    <>
      {caption === undefined ? null : <TableCaption>{caption}</TableCaption>}
      <HeaderRows table={table} sticky={bounded} />
      <TableBody>
        {model.lines.length === 0 ? (
          <TableRow>
            <TableCell colSpan={columns.length} className="h-24 text-center text-muted-foreground">
              {emptyMessage}
            </TableCell>
          </TableRow>
        ) : (
          model.lines.map(renderLine)
        )}
      </TableBody>
      {showGrandTotal ? (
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
            entries={model.result.total.aggregates}
            header={
              <>
                <span>{totalsLabels.grandTotal}</span>
                <span className="text-xs font-normal text-muted-foreground">
                  {groupingLabels.rowCount(model.result.total.rowCount)}
                </span>
              </>
            }
          />
        </TableFooter>
      ) : null}
    </>
  );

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
            groups: model.result.groups,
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
      {bounded ? (
        // A bounded viewport is the one scroll container around the table (the kit's Table adds its own, which
        // the sticky header and grand total would stick to instead), so the rows scroll under both.
        <div data-slot="data-table-viewport" className="relative w-full overflow-auto rounded-md border" style={{ maxHeight }}>
          <table data-slot="data-table" aria-label={ariaLabel} className="w-full caption-bottom text-sm">
            {body}
          </table>
        </div>
      ) : (
        <Table data-slot="data-table" aria-label={ariaLabel}>
          {body}
        </Table>
      )}
      <div role="status" aria-live="polite" className="sr-only" data-slot="data-table-analytics-status">
        {announcement}
      </div>
    </div>
  );
}
