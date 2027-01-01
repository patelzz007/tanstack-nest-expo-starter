// The analytics feature (spec §5.9): the panels around an analytical DataTable. A strip of key figures above the
// table, whose values the consumer computes (the grid only displays them, through the formatting domain), and an
// optional chart of the top-level groups' totals. Recharts lives only in that panel, in a chunk loaded when the
// panel first opens, so a table without an open chart never downloads it.

import type { ColumnFormatInput, KpiValueInput } from "@repo/ui-kit-logic";
import type { LucideIcon } from "lucide-react";

import { type GridFeature, localisedGridFeature } from "../../grid-feature";
import { ANALYTICS_VIEW } from "../analytics/analytics-view-config";

/** One key figure, as the consumer computed it. */
export interface DataTableKpi {
  readonly id: string;
  readonly label: string;
  /** The value, and optionally the previous period's, a target and history; every number finite. */
  readonly value: KpiValueInput;
  /** How the value is written: a number, a currency (the value in minor units) or a percentage; a number by default. */
  readonly format?: ColumnFormatInput;
  readonly icon?: LucideIcon;
}

/** The copy of the analytics panels. */
export interface AnalyticsLabels {
  readonly keyFigures: string;
  readonly noPrevious: string;
  readonly comparedWithPrevious: string;
  readonly invalidKpi: string;
  readonly showChart: string;
  readonly hideChart: string;
  readonly chartTitle: (aggregate: string, level: string) => string;
  readonly chartNeedsGroups: string;
  readonly chartNeedsMeasure: string;
}

/** The English copy. */
export const DEFAULT_ANALYTICS_LABELS: AnalyticsLabels = {
  keyFigures: "Key figures",
  noPrevious: "No previous period to compare with",
  comparedWithPrevious: "vs previous period",
  invalidKpi: "Not available",
  showChart: "Show chart",
  hideChart: "Hide chart",
  chartTitle: (aggregate: string, level: string): string => `${aggregate} by ${level}`,
  chartNeedsGroups: "Group the rows to chart their totals.",
  chartNeedsMeasure: "Aggregate a column to chart it.",
};

/** The chart panel's options. */
export interface AnalyticsChartOptions {
  /** The measure column charted; the first measure when left out. */
  readonly column?: string;
  /** Which of its aggregations is charted; the first when left out. */
  readonly aggregator?: string;
  /** Whether the panel starts open; closed by default. */
  readonly initiallyOpen?: boolean;
}

/** How the analytics feature behaves. */
export interface AnalyticsOptions {
  /** The chart panel: on with `true` or options; off by default. */
  readonly chart?: boolean | AnalyticsChartOptions;
  readonly labels?: Partial<AnalyticsLabels>;
}

/** What the analytics feature tells the rest of the grid. */
export interface AnalyticsConfig {
  readonly chart: AnalyticsChartOptions | null;
  readonly labels: AnalyticsLabels;
}

declare module "../../grid-types" {
  interface GridFeatureConfig {
    readonly analytics?: AnalyticsConfig;
  }
}

/** The chart options a written option stands for. */
function chartOf(chart: boolean | AnalyticsChartOptions | undefined): AnalyticsChartOptions | null {
  if (chart === undefined || chart === false) {
    return null;
  }
  return chart === true ? {} : chart;
}

/** Key figures above the table, and an optional chart of the groups' totals. */
export function analytics(options: AnalyticsOptions = {}): GridFeature {
  return localisedGridFeature(
    (pack): AnalyticsLabels => ({ ...(pack?.analytics ?? DEFAULT_ANALYTICS_LABELS), ...options.labels }),
    (labels: AnalyticsLabels): GridFeature => ({
      id: "analytics",
      requires: [],
      tableFeatures: {},
      config: { analyticsView: ANALYTICS_VIEW, analytics: { chart: chartOf(options.chart), labels } },
    }),
  );
}
