// The analytics view as a feature's configuration (#51, plan 13.3). Grouping, aggregation, conditional formatting,
// pivoting and the analytics panels each put the view here, and DataTable draws whatever view its features gave it.
// So the view, with its group rows, pivot and charts, is in a bundle only when a feature that needs it is, and a plain
// records table does not carry it. DataTable imports only this module's types.

import {
  DataTableAnalyticsView,
  type DataTableAnalyticsViewProps,
} from "@repo/ui/components/data-table/analytics/data-table-analytics-view";
import type { RowData } from "@tanstack/react-table";
import type * as React from "react";

/** The component that draws a table's grouped, aggregated or pivoted body. */
export type GridAnalyticsView = <TData extends RowData>(props: DataTableAnalyticsViewProps<TData>) => React.JSX.Element;

declare module "../../grid-types" {
  interface GridFeatureConfig {
    /** The analytics view, set by every analytics feature; DataTable draws it in place of its own body. */
    readonly analyticsView?: GridAnalyticsView;
  }
}

/** The view every analytics feature puts in its configuration. */
export const ANALYTICS_VIEW: GridAnalyticsView = DataTableAnalyticsView;
