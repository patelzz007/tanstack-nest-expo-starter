"use client";

// The analytics state of a DataTable (ADR-0033's rules): the grouping levels, which groups are open, the group
// filters and, with pivoting, the view and the pivot configuration. A consumer controls any slice with
// `analyticsState` and hears every change with `onAnalyticsStateChange`, or leaves it to the table; a slice it stops
// controlling keeps its last value. Each slice is plain, serialisable data, so it can be saved or put in a URL.

import {
  AggregatorIdSchema,
  ALL_GROUPS_EXPANDED,
  GROUPING_LIMITS,
  type GridChangeSource,
  type GridStateChange,
  type GroupExpansion,
  emptyPivotConfig,
  type PivotConfig,
  type ServerPivotSource,
} from "@repo/ui-kit-logic";
import * as React from "react";
import { z } from "zod";

import type { GridFeatureConfig } from "../../grid-feature";
import { useGridState } from "../../use-grid-state";
import type { DataTableKpi } from "../analytics-panels/analytics";
import type { GroupingConfig } from "../grouping/grouping";
import type { DataTableView } from "../pivoting/pivoting";

/** The most group filters a table keeps. */
export const MAX_GROUP_FILTERS = 50;

/** The longest column or filter id the analytics state holds. */
const MAX_ID_LENGTH = 200;

/** The longest decimal text a group filter compares with. */
const MAX_FILTER_VALUE_LENGTH = 400;

const IdSchema = z.string().min(1).max(MAX_ID_LENGTH);
const DirectionSchema = z.enum(["asc", "desc"]);

/** How one grouping level orders its groups: by key, or by one of a column's aggregates. */
export const GroupLevelSortSchema = z.discriminatedUnion("by", [
  z.object({ by: z.literal("key"), direction: DirectionSchema }).readonly(),
  z
    .object({ by: z.literal("aggregate"), column: IdSchema, aggregator: AggregatorIdSchema, direction: DirectionSchema })
    .readonly(),
]);

/** How one grouping level orders its groups. */
export type GroupLevelSort = z.infer<typeof GroupLevelSortSchema>;

/** One grouping level: the column, and how its groups are ordered (by key, ascending, when left out). */
export const GroupingLevelStateSchema = z.object({ column: IdSchema, sort: GroupLevelSortSchema.optional() }).readonly();

/** One grouping level. */
export type GroupingLevelState = z.infer<typeof GroupingLevelStateSchema>;

/** The grouping levels, outermost first. */
export const GroupingStateSchema = z
  .array(GroupingLevelStateSchema)
  .max(GROUPING_LIMITS.maxLevels * 2)
  .readonly();

/**
 * One group filter (`having`): the groups of level `depth` (the deepest when left out) whose aggregate of `column`
 * fails the comparison with `value`, exact decimal text, are hidden and counted.
 */
export const GroupFilterStateSchema = z
  .object({
    id: IdSchema,
    column: IdSchema,
    aggregator: AggregatorIdSchema,
    operator: z.enum(["eq", "ne", "gt", "gte", "lt", "lte"]),
    value: z.string().max(MAX_FILTER_VALUE_LENGTH),
    depth: z
      .number()
      .int()
      .min(0)
      .max(GROUPING_LIMITS.maxLevels - 1)
      .optional(),
  })
  .readonly();

/** One group filter. */
export type GroupFilterState = z.infer<typeof GroupFilterStateSchema>;

/** The group filters. */
export const GroupFiltersStateSchema = z.array(GroupFilterStateSchema).max(MAX_GROUP_FILTERS).readonly();

/** The analytics slices of a DataTable. */
export interface DataTableAnalyticsState {
  /** The grouping levels, outermost first. */
  readonly grouping: readonly GroupingLevelState[];
  readonly groupExpansion: GroupExpansion;
  readonly groupFilters: readonly GroupFilterState[];
  /** The table view or the pivot view (with the pivoting feature). */
  readonly view: DataTableView;
  /** The pivot configuration, versioned, so it can be saved and restored. */
  readonly pivot: PivotConfig;
}

/** The name of one analytics slice. */
export type DataTableAnalyticsSlice = keyof DataTableAnalyticsState & string;

/** Every analytics slice. */
export const DATA_TABLE_ANALYTICS_SLICES: readonly DataTableAnalyticsSlice[] = [
  "grouping",
  "groupExpansion",
  "groupFilters",
  "view",
  "pivot",
];

/** The props a DataTable takes for its analytics state. */
export interface DataTableAnalyticsProps {
  /** The slices the consumer controls. A slice left out stays with the table. */
  readonly analyticsState?: Partial<DataTableAnalyticsState>;
  /** Where the table's own slices start. */
  readonly initialAnalyticsState?: Partial<DataTableAnalyticsState>;
  /** Told of every change, with the whole next state and the slice that changed. */
  readonly onAnalyticsStateChange?: (next: DataTableAnalyticsState, change: GridStateChange<DataTableAnalyticsSlice>) => void;
  /**
   * Where the pivot view aggregates: the server, through the GridAggregateSource port with the consumer's query
   * bound. Without one the pivot is computed from the table's rows.
   */
  readonly pivotSource?: ServerPivotSource;
  /** The key figures above the table (with the analytics feature), computed by the consumer. */
  readonly kpis?: readonly DataTableKpi[];
}

/** The analytics state before anything happened: the features' starting points, then the consumer's. */
export function createInitialAnalyticsState(
  config: Partial<GridFeatureConfig>,
  initial: Partial<DataTableAnalyticsState> | undefined,
): DataTableAnalyticsState {
  const groupingConfig: GroupingConfig | undefined = config.grouping;
  return {
    grouping: [],
    groupExpansion: groupingConfig?.initialExpansion ?? ALL_GROUPS_EXPANDED,
    groupFilters: [],
    view: config.pivoting?.initialView ?? "table",
    pivot: config.pivoting?.initialConfig ?? emptyPivotConfig(),
    ...initial,
  };
}

/** The resolved analytics state, and the one way to change a slice. */
export interface AnalyticsStateHandle {
  readonly state: DataTableAnalyticsState;
  readonly update: <TSlice extends DataTableAnalyticsSlice>(
    slice: TSlice,
    updater: DataTableAnalyticsState[TSlice] | ((previous: DataTableAnalyticsState[TSlice]) => DataTableAnalyticsState[TSlice]),
    source?: GridChangeSource,
  ) => void;
}

/** A DataTable's analytics state: one store, resolved against the consumer's controlled slices. */
export function useAnalyticsState(config: Partial<GridFeatureConfig>, props: DataTableAnalyticsProps): AnalyticsStateHandle {
  const [initialState] = React.useState(() => createInitialAnalyticsState(config, props.initialAnalyticsState));
  const handle = useGridState<DataTableAnalyticsState>({
    keys: DATA_TABLE_ANALYTICS_SLICES,
    initialState,
    state: props.analyticsState,
    onStateChange: props.onAnalyticsStateChange,
  });
  return {
    state: handle.state,
    update: (slice, updater, source = "user") => handle.update(slice, updater, source),
  };
}
