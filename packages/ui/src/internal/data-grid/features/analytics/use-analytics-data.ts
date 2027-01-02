"use client";

// The analytics view's state and what it asks a server for (#51, round 2). DataTable calls this hook before it draws
// either body, since the rows of a server's grouped view are the records its answer holds. It is small and draws
// nothing; the view itself stays in the analytics features' configuration, out of a plain table's bundle. It holds
// the analytics slices (grouping, expansion, group filters, view, pivot) and "show more", and with an analytics source
// makes the request of the grouped view from them and the grid's own query: its filter, its search and its sorting.
// DataTable loads the request before it builds the table, so the table's rows are the records the server sent.

import {
  GRID_ANALYTICS_AGGREGATORS,
  type GridAnalyticsMeasure,
  type GridAnalyticsRequest,
  type GridGroupFilter,
  type GridGroupSort,
  type GridQuery,
} from "@repo/contracts";
import {
  analyticsGroupsRequest,
  GridDecimal,
  gridWarning,
  showMoreOf,
  type AnalyticsLevelInput,
  type GridAnalyticsPort,
  type GridWarnings,
} from "@repo/ui-kit-logic";
import type { RowData } from "@tanstack/react-table";
import * as React from "react";

import type { GridFeatureConfig } from "../../grid-feature";
import type { AnalyticsAggregation, AnalyticsMeasure } from "../aggregation/aggregation";
import type { PaginationConfig } from "../pagination/pagination";
import {
  GroupFiltersStateSchema,
  useAnalyticsState,
  type AnalyticsStateHandle,
  type DataTableAnalyticsProps,
  type GroupFilterState,
  type GroupingLevelState,
} from "./analytics-state";

/** How many children a group shows before "show more". */
export const GROUP_PAGE_SIZE = 50;

/** What the analytics view's data hook is given. */
export interface AnalyticsDataInput<TData extends RowData> {
  readonly config: Partial<GridFeatureConfig>;
  readonly props: DataTableAnalyticsProps & { readonly analyticsSource?: GridAnalyticsPort<TData> | undefined };
  /** The grid's query: its filter and search match the records, its sorting orders them and the groups. */
  readonly query: GridQuery;
  /** The ids of the table's columns, so a level or measure that names none is left out. */
  readonly columnIds: readonly string[];
  readonly warnings: GridWarnings;
}

/** The analytics view's state, and what a server is asked. */
export interface AnalyticsData {
  readonly handle: AnalyticsStateHandle;
  /** The grouped view's request, with the analytics view, a source and the table view; `null` otherwise. */
  readonly request: GridAnalyticsRequest | null;
  /** The fields of the levels the request groups by. */
  readonly fields: readonly string[];
  readonly pageSize: number;
  /** Shows one page more of the group `id`, which shows `shown` children now. */
  readonly showMore: (id: string, shown: number) => void;
}

/**
 * The places an aggregation asks for: its own, or 10 for a percentage, so the table rounds it once as it writes it, and 2 for the rest. A measure
 * has one scale on the wire, the largest its aggregations ask for.
 */
function scaleOf(aggregation: AnalyticsAggregation): number {
  return aggregation.request.scale ?? (aggregation.request.aggregator === "percentOfTotal" ? 10 : 2);
}

/**
 * A measure as the server is asked for it, or `null` when the server computes none of its aggregations. A weighted
 * average is weighed by the measure's `weightColumn`, and left out, with a warning, when it has none.
 */
function wireMeasure(measure: AnalyticsMeasure, warnings: GridWarnings): GridAnalyticsMeasure | null {
  const ids = [
    ...new Set(measure.aggregations.map((aggregation: AnalyticsAggregation): string => aggregation.request.aggregator)),
  ];
  const { weightColumnId } = measure;
  const aggregations = ids.flatMap((id: string): GridAnalyticsMeasure["aggregations"] => {
    const known = GRID_ANALYTICS_AGGREGATORS.find((candidate: string): boolean => candidate === id);
    const unweighed = known === "weightedAverage" && weightColumnId === null;
    if (known !== undefined && !unweighed) return [known];
    warnings.warn(
      gridWarning(
        "invalid-option",
        "aggregation",
        unweighed
          ? `The weighted average of "${measure.columnId}" needs a weightColumn; it is left out.`
          : `The server does not compute "${id}" of "${measure.columnId}"; it is left out.`,
      ),
    );
    return [];
  });
  if (aggregations.length === 0) return null;
  const rounded = measure.aggregations.find(
    (aggregation: AnalyticsAggregation): boolean => aggregation.request.rounding !== undefined,
  );
  const rounding: GridAnalyticsMeasure["rounding"] = rounded?.request.rounding ?? "half-even";
  const percent = measure.aggregations.find(
    (aggregation: AnalyticsAggregation): boolean => aggregation.request.aggregator === "percentOfTotal",
  );
  const base = percent?.request.percentOf;
  return {
    id: measure.columnId,
    field: measure.columnId,
    aggregations,
    scale: Math.max(...measure.aggregations.map(scaleOf)),
    rounding,
    ...(base === undefined ? {} : { percentOf: base }),
    ...(weightColumnId === null || !aggregations.includes("weightedAverage") ? {} : { weightField: weightColumnId }),
  };
}

/**
 * The group filters as the server is asked for them: each on its level (the deepest when it names none), its value
 * as exact decimal text. A filter whose value is not a number, or whose aggregate the request does not ask for, is left
 * out with a warning.
 */
function wireFilters(
  filters: readonly GroupFilterState[],
  levels: number,
  measures: readonly GridAnalyticsMeasure[],
  warnings: GridWarnings,
): GridGroupFilter[] {
  return filters.flatMap((filter: GroupFilterState): GridGroupFilter[] => {
    const value = GridDecimal.parse(filter.value);
    const depth = filter.depth ?? levels - 1;
    const measure = measures.find((candidate: GridAnalyticsMeasure): boolean => candidate.id === filter.column);
    const aggregator = measure?.aggregations.find((id: string): boolean => id === filter.aggregator);
    const problem = !value.ok
      ? `compares with "${filter.value}", which is not a number`
      : aggregator === undefined
        ? `reads "${filter.aggregator}" of "${filter.column}", which the server is not asked for`
        : null;
    if (problem !== null) {
      warnings.warn(gridWarning("invalid-option", "grouping", `The group filter "${filter.id}" ${problem}; it is ignored.`));
    }
    if (!value.ok || aggregator === undefined || depth < 0 || depth >= levels) return [];
    const text = value.value.isZero() ? "0" : value.value.toString();
    return [{ depth, measure: filter.column, aggregator, operator: filter.operator, value: text }];
  });
}

/** A level's own order on the wire: by key, or by one of its measures' aggregates when the request has that measure. */
function levelSort(level: GroupingLevelState, measures: readonly GridAnalyticsMeasure[]): GridGroupSort[] {
  const { sort } = level;
  if (sort === undefined) return [];
  if (sort.by === "key") return [{ by: "key", direction: sort.direction, nulls: "last" }];
  const measure = measures.find((candidate: GridAnalyticsMeasure): boolean => candidate.id === sort.column);
  const aggregator = measure?.aggregations.find((id: string): boolean => id === sort.aggregator);
  return measure === undefined || aggregator === undefined
    ? []
    : [{ by: "aggregate", measure: measure.id, aggregator, direction: sort.direction, nulls: "last" }];
}

/** The levels the server is asked to group by: known columns the grouping feature allows, each once. */
function levelsOf(
  grouping: readonly GroupingLevelState[],
  config: Partial<GridFeatureConfig>,
  columnIds: readonly string[],
): GroupingLevelState[] {
  if (config.grouping === undefined) return [];
  const allowed = config.grouping.columns;
  const seen = new Set<string>();
  return grouping.filter((level: GroupingLevelState): boolean => {
    const known = columnIds.includes(level.column) && (allowed === null || allowed.includes(level.column));
    if (!known || seen.has(level.column)) return false;
    seen.add(level.column);
    return true;
  });
}

/** The analytics view's state, and the request of its grouped view when a server computes it. */
export function useAnalyticsData<TData extends RowData>(input: AnalyticsDataInput<TData>): AnalyticsData {
  const { config, props, query, columnIds, warnings } = input;
  const handle = useAnalyticsState(config, props);
  const [shown, setShown] = React.useState<ReadonlyMap<string, number>>(new Map());
  const { state } = handle;
  const levels = levelsOf(state.grouping, config, columnIds);
  const fields = levels.map((level: GroupingLevelState): string => level.column);

  // Once per source: the measures and their warnings come from the configuration, which does not change.
  const [measures] = React.useState((): GridAnalyticsMeasure[] =>
    props.analyticsSource === undefined
      ? []
      : (config.aggregation?.measures ?? []).flatMap((measure: AnalyticsMeasure): GridAnalyticsMeasure[] => {
          const wire = wireMeasure(measure, warnings);
          return wire === null ? [] : [wire];
        }),
  );
  // Made again only when the filters or the number of levels change, so a warning about one is given once, not on
  // every render.
  const filtersKey = JSON.stringify([state.groupFilters, levels.length]);
  const [wired, setWired] = React.useState<{ readonly key: string; readonly having: readonly GridGroupFilter[] } | null>(null);
  let having = wired?.having ?? [];
  if (wired?.key !== filtersKey) {
    having = wireFilters(GroupFiltersStateSchema.parse(state.groupFilters), levels.length, measures, warnings);
    setWired({ key: filtersKey, having });
  }

  const tableView = config.pivoting === undefined || state.view === "table";
  // With a pager, the top level is paged by number.
  const pager: PaginationConfig | undefined = config.pagination;
  const request =
    props.analyticsSource === undefined || config.analyticsView === undefined || !tableView
      ? null
      : analyticsGroupsRequest({
          match: { filter: query.filter, search: query.search },
          levels: levels.map((level: GroupingLevelState): AnalyticsLevelInput => ({
            field: level.column,
            sort: levelSort(level, measures),
          })),
          measures,
          sorting: query.sorting,
          grandTotal: config.totals?.grandTotal ?? false,
          expansion: state.groupExpansion,
          pageSize: GROUP_PAGE_SIZE,
          shown,
          having,
          // With a pager, the top level is paged by number: the server counts and cuts the groups.
          ...(pager === undefined || query.pagination.kind !== "offset"
            ? {}
            : { topPage: { pageIndex: query.pagination.pageIndex, pageSize: query.pagination.pageSize } }),
        });

  // A new grouping, filter or search starts every group at its first page again.
  const resetKey = JSON.stringify([fields, query.filter, query.search]);
  const [lastReset, setLastReset] = React.useState(resetKey);
  if (lastReset !== resetKey) {
    setLastReset(resetKey);
    setShown(new Map());
  }

  return {
    handle,
    request,
    fields,
    pageSize: GROUP_PAGE_SIZE,
    showMore: (id: string, current: number): void =>
      setShown((previous: ReadonlyMap<string, number>) => showMoreOf(previous, id, current, GROUP_PAGE_SIZE)),
  };
}
