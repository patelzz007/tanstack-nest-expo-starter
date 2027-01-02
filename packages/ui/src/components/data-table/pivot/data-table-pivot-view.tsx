"use client";

// The pivot view of a DataTable: its settings, the cross-tab, and what the pivot left out, said plainly (columns past
// the limit, records hidden by filters, groups a server dropped). It reads and writes the pivot configuration in the
// analytics state, so a consumer can control it and save it with the grid preferences.

import {
  type ColumnFormat,
  type GridWarnings,
  mapValue,
  withPivotSort,
  type PivotConfig,
  type PivotMeasureColumn,
  type ServerPivotSource,
} from "@repo/ui-kit-logic";
import { Button } from "@repo/ui/components/button";
import { Skeleton } from "@repo/ui/components/skeleton";
import type { GridFeatureConfig, GridRuntime, GridTableFeatures } from "@repo/ui/internal/data-grid";
import { aggregatorLabel } from "@repo/ui/internal/data-grid/features/aggregation/aggregation-labels";
import { DEFAULT_AGGREGATION_LABELS } from "@repo/ui/internal/data-grid/features/aggregation/aggregation-labels";
import type { ColumnSizingConfig } from "@repo/ui/internal/data-grid/features/column-sizing/column-sizing";
import type { PivotingConfig } from "@repo/ui/internal/data-grid/features/pivoting/pivoting";
import { usePivotModel } from "@repo/ui/internal/data-grid/features/pivoting/use-pivot-model";
import type { ReactTable, RowData } from "@tanstack/react-table";
import * as React from "react";

import { DataTablePivotPanel } from "./data-table-pivot-panel";
import { DataTablePivotTable, type PivotTableSizing, type PivotTableSorting } from "./data-table-pivot-table";

/** The props of {@link DataTablePivotView}. */
export interface DataTablePivotViewProps<TData extends RowData> {
  readonly table: ReactTable<GridTableFeatures, TData>;
  readonly config: Partial<GridFeatureConfig>;
  readonly pivoting: PivotingConfig;
  readonly pivot: PivotConfig;
  readonly onPivotChange: (pivot: PivotConfig) => void;
  readonly source: ServerPivotSource | undefined;
  readonly warnings: GridWarnings;
  readonly locale: string;
  readonly density: "compact" | "default" | "spacious";
  /** Controls drawn before the pivot settings, such as the view switch. */
  readonly toolbarStart?: React.ReactNode;
  readonly caption?: React.ReactNode;
  /** The grid's runtime: the widths it keeps, and its one live region. */
  readonly runtime: GridRuntime;
  /** A divider between every column (DataTable's `hasBorder`). */
  readonly hasBorder: boolean;
}

/** `ids` with `id` added, or taken out when it is there. */
function toggled(ids: readonly string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id];
}

/** The pivot view: settings, notes, and the cross-tab or its loading, failed or empty state. */
export function DataTablePivotView<TData extends RowData>(props: DataTablePivotViewProps<TData>): React.JSX.Element {
  const { table, config, pivoting, pivot, onPivotChange, source, warnings, locale, density } = props;
  const { labels } = pivoting;
  const aggregationLabels = config.aggregation?.labels ?? DEFAULT_AGGREGATION_LABELS;
  const model = usePivotModel({ table, config, pivot, source, warnings, labels });
  const fieldNames = new Map([...model.dimensions, ...model.values].map((option) => [option.id, option.label]));
  const fieldLabel = (fieldId: string): string => mapValue(fieldNames, fieldId, fieldId);
  const fieldOfValue = new Map(pivot.values.map((value) => [value.id, value.field]));
  /** An aggregator's name: its label, else its id (a custom aggregator). */
  const nameOfAggregator = (aggregator: string): string => aggregatorLabel(aggregationLabels, aggregator) ?? aggregator;
  const aggregateLabel = (valueId: string, aggregator: string): string => {
    return aggregationLabels.aggregateOf(nameOfAggregator(aggregator), fieldLabel(mapValue(fieldOfValue, valueId, valueId)));
  };
  const measureLabel = (measure: PivotMeasureColumn): string =>
    measure.label ?? aggregateLabel(measure.value, measure.aggregator);
  const measureFormats = new Map(
    (config.aggregation?.measures ?? []).map((measure): [string, ColumnFormat | undefined] => [measure.columnId, measure.format]),
  );
  const formats = new Map(
    pivot.values.map((value): [string, ColumnFormat | undefined] => [value.id, measureFormats.get(value.field)]),
  );

  const { runtime } = props;
  const { sorting: sortingConfig } = config;
  // Named by its type, so the column-sizing feature's config key is known to any program that reaches this view.
  const sizingConfig: ColumnSizingConfig | undefined = config.columnSizing;
  // The widths live in the grid's one columnSizing slice, so they persist and are saved in views as the table's do.
  const sizing: PivotTableSizing | undefined =
    sizingConfig === undefined
      ? undefined
      : {
          widths: runtime.state.columnSizing,
          bounds: sizingConfig.bounds,
          steps: sizingConfig.steps,
          labels: sizingConfig.labels,
          onResize: (key: string, width: number | null): void =>
            runtime.update(
              "columnSizing",
              (previous) =>
                width === null
                  ? Object.fromEntries(Object.entries(previous).filter(([id]) => id !== key))
                  : { ...previous, [key]: width },
              "user",
            ),
        };
  const sorting: PivotTableSorting | undefined =
    sortingConfig === undefined
      ? undefined
      : {
          rows: pivot.rows,
          columns: pivot.columns,
          labels: sortingConfig.labels,
          onSort: (axis, sort, said): void => {
            onPivotChange({ ...pivot, [axis]: withPivotSort(pivot[axis], sort) });
            runtime.announce(said);
          },
        };

  /** The body: what there is to show. */
  const body = (): React.JSX.Element => {
    const { state } = model;
    switch (state.status) {
      case "idle":
        return (
          <p
            data-slot="data-table-pivot-empty"
            className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground"
          >
            {labels.chooseValue}
          </p>
        );
      case "loading":
        return (
          <div role="status" aria-live="polite" data-slot="data-table-pivot-loading" className="flex flex-col gap-2">
            <span className="sr-only">{labels.loading}</span>
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-2/3" />
          </div>
        );
      case "failed":
        return (
          <div
            role="alert"
            data-slot="data-table-pivot-failed"
            className="flex flex-col items-start gap-2 rounded-md border p-4 text-sm"
          >
            <p className="font-medium">{labels.failed}</p>
            <ul className="text-muted-foreground">
              {state.issues.map((issue) => (
                <li key={issue}>{issue}</li>
              ))}
            </ul>
            <Button size="sm" variant="outline" onClick={model.retry}>
              {labels.retry}
            </Button>
          </div>
        );
      case "ready": {
        const { result, serverTruncated, refreshing } = state;
        const hidden = result.counts.filteredOut + result.counts.hiddenByValueFilter;
        return (
          <>
            {result.truncation === null ? null : (
              <p role="note" data-slot="data-table-pivot-truncated" className="text-sm text-muted-foreground">
                {labels.truncated(
                  result.truncation.shownColumns,
                  result.truncation.totalColumns,
                  result.truncation.hiddenRecords,
                )}
              </p>
            )}
            {hidden === 0 ? null : (
              <p role="note" data-slot="data-table-pivot-hidden" className="text-sm text-muted-foreground">
                {labels.hiddenByFilters(hidden)}
              </p>
            )}
            {serverTruncated === null ? null : (
              <p role="note" data-slot="data-table-pivot-server-truncated" className="text-sm text-warning-foreground">
                {labels.serverTruncated(serverTruncated.hiddenGroups)}
              </p>
            )}
            <div
              className="overflow-x-auto data-[refreshing=true]:opacity-70"
              data-refreshing={refreshing}
              aria-busy={refreshing}
            >
              <DataTablePivotTable
                result={result}
                fieldLabel={fieldLabel}
                measureLabel={measureLabel}
                formats={formats}
                labels={labels}
                aggregationLabels={aggregationLabels}
                locale={locale}
                density={density}
                caption={props.caption}
                sizing={sizing}
                sorting={sorting}
                hasBorder={props.hasBorder}
                onToggleRow={(id) =>
                  onPivotChange({ ...pivot, collapsed: { ...pivot.collapsed, rows: toggled(pivot.collapsed.rows, id) } })
                }
                onToggleColumn={(id) =>
                  onPivotChange({ ...pivot, collapsed: { ...pivot.collapsed, columns: toggled(pivot.collapsed.columns, id) } })
                }
              />
            </div>
          </>
        );
      }
    }
  };

  return (
    <div data-slot="data-table-pivot-view" className="flex min-w-0 flex-col gap-2">
      <div data-slot="data-table-analytics-toolbar" className="flex flex-wrap items-center gap-2">
        {props.toolbarStart}
        <DataTablePivotPanel
          pivot={pivot}
          onPivotChange={onPivotChange}
          dimensions={model.dimensions}
          values={model.values}
          aggregators={pivoting.aggregators}
          aggregatorLabel={nameOfAggregator}
          aggregateLabel={aggregateLabel}
          labels={labels}
        />
      </div>
      {body()}
    </div>
  );
}
