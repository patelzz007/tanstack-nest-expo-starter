// The pivoting feature (spec §5.5, Phase 9 UI): a pivot view of a DataTable's records, beside the table view. The
// cross-tab is the server's (#51, round 2): the table's analytics port answers it (`pivotSource` on DataTable
// overrides that source); nothing is pivoted in the browser. The configuration is the versioned PivotConfig, so it can
// be saved in the grid preferences' pivot blob and restored; it lives in the analytics state, controlled or not.

import {
  AggregatorIdSchema,
  emptyPivotConfig,
  gridWarning,
  PivotConfigSchema,
  type PivotConfig,
  type PivotConfigInput,
} from "@repo/ui-kit-logic";

import { type GridFeature, localisedGridFeature } from "../../grid-feature";
import { ANALYTICS_VIEW } from "../analytics/analytics-view-config";
import { DEFAULT_PIVOT_LABELS, type PivotLabels } from "./pivot-labels";

/** Which view a table with pivoting shows. */
export type DataTableView = "table" | "pivot";

/** How the pivoting feature behaves. */
export interface PivotingOptions {
  /** The columns a person may pivot by, as rows or columns; every column when left out. */
  readonly dimensions?: readonly string[];
  /** The columns a person may aggregate; the aggregation feature's measures, else every column, when left out. */
  readonly values?: readonly string[];
  /** The aggregators the panel offers. */
  readonly aggregators?: readonly string[];
  /** The pivot it starts with; an invalid one is replaced by an empty pivot, with a warning. */
  readonly initialConfig?: PivotConfigInput;
  /** The view it starts in; the table by default. */
  readonly initialView?: DataTableView;
  readonly labels?: Partial<PivotLabels>;
}

/** What the pivoting feature tells the rest of the grid. */
export interface PivotingConfig {
  readonly dimensions: readonly string[] | null;
  readonly values: readonly string[] | null;
  readonly aggregators: readonly string[];
  readonly initialConfig: PivotConfig;
  readonly initialView: DataTableView;
  readonly labels: PivotLabels;
}

declare module "../../grid-types" {
  interface GridFeatureConfig {
    readonly pivoting?: PivotingConfig;
  }
}

/** The aggregators offered when none are named. */
const DEFAULT_AGGREGATORS: readonly string[] = ["sum", "count", "average", "min", "max", "distinctCount"];

/** A pivot view of the records, configured by a panel, with row, column and grand totals. */
export function pivoting(options: PivotingOptions = {}): GridFeature {
  const parsed = PivotConfigSchema.safeParse(options.initialConfig ?? emptyPivotConfig());
  const aggregators = (options.aggregators ?? DEFAULT_AGGREGATORS).filter((id) => AggregatorIdSchema.safeParse(id).success);
  return localisedGridFeature(
    (pack): PivotLabels => ({ ...(pack?.pivot ?? DEFAULT_PIVOT_LABELS), ...options.labels }),
    (labels: PivotLabels): GridFeature => ({
      id: "pivoting",
      requires: [],
      tableFeatures: {},
      config: {
        analyticsView: ANALYTICS_VIEW,
        pivoting: {
          dimensions: options.dimensions ?? null,
          values: options.values ?? null,
          aggregators,
          initialConfig: parsed.success ? parsed.data : emptyPivotConfig(),
          initialView: options.initialView ?? "table",
          labels,
        },
      },
      setup: ({ warnings }): undefined => {
        if (!parsed.success) {
          warnings.warn(
            gridWarning(
              "invalid-option",
              "pivoting",
              `The initial pivot is not valid (${parsed.error.issues.map((issue) => issue.message).join("; ")}); an empty pivot is used.`,
            ),
          );
        }
        return undefined;
      },
    }),
  );
}
