// The grouping feature (spec §5.5, Phase 5.2). It lets a DataTable sort its rows into groups by one or more columns,
// with counts, expand and collapse, group-level sorting and group-level filtering (`having`). The server groups
// (#51, round 2: the analytics port's grouped view, exact, with stable ids and named null buckets); TanStack's grouped
// row model is not used. This module only says how the feature is configured; the analytics view draws it.

import type { GroupExpansion } from "@repo/ui-kit-logic";
import { ALL_GROUPS_COLLAPSED, ALL_GROUPS_EXPANDED } from "@repo/ui-kit-logic";

import { type GridFeature, localisedGridFeature } from "../../grid-feature";
import { ANALYTICS_VIEW } from "../analytics/analytics-view-config";
import { DEFAULT_GROUPING_LABELS, type GroupingLabels } from "./grouping-labels";

/** How the grouping feature behaves. */
export interface GroupingOptions {
  /** The columns a person may group by, in menu order; every column with a label by default. */
  readonly columns?: readonly string[];
  /** Whether groups start open (`expanded`, the default) or closed. */
  readonly defaultExpanded?: boolean;
  /** Whether the toolbar shows the group-by control; on by default. */
  readonly control?: boolean;
  readonly labels?: Partial<GroupingLabels>;
}

/** What the grouping feature tells the rest of the grid. */
export interface GroupingConfig {
  /** The columns a person may group by, or `null` for every column with a label. */
  readonly columns: readonly string[] | null;
  /** Where the group expansion starts, and where "reset" goes back to. */
  readonly initialExpansion: GroupExpansion;
  readonly control: boolean;
  readonly labels: GroupingLabels;
}

declare module "../../grid-types" {
  interface GridFeatureConfig {
    readonly grouping?: GroupingConfig;
  }
}

/** Grouping by columns, with counts, expand and collapse, group sorting and group filters. */
export function grouping(options: GroupingOptions = {}): GridFeature {
  return localisedGridFeature(
    (pack): GroupingLabels => ({ ...(pack?.grouping ?? DEFAULT_GROUPING_LABELS), ...options.labels }),
    (labels: GroupingLabels): GridFeature => ({
      id: "grouping",
      requires: [],
      tableFeatures: {},
      config: {
        analyticsView: ANALYTICS_VIEW,
        grouping: {
          columns: options.columns ?? null,
          initialExpansion: options.defaultExpanded === false ? ALL_GROUPS_COLLAPSED : ALL_GROUPS_EXPANDED,
          control: options.control ?? true,
          labels,
        },
      },
    }),
  );
}
