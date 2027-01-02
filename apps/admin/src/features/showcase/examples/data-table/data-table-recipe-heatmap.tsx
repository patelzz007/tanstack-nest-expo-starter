import type { ShowcaseDatasetMeta } from "@repo/contracts";
import { type OrderHourRow, OrderHourRowSchema } from "@repo/contracts/showcase";
import { itemAt } from "@repo/ui-kit-logic";
import { analyticsCell, DataTable, type DataTableColumnDef, type GridState } from "@repo/ui/components/data-table";
import { cellRenderer, type CellRendererSpec } from "@repo/ui/components/data-table-cells/data-table-cells";
import * as React from "react";

import { useShowcaseDatasetMeta, useShowcaseDatasetSource } from "@/features/showcase/application/showcase-dataset-source";
import { showcaseKpisOf } from "@/features/showcase/utils/showcase-presentation";

import { DataTableFrame } from "./data-table-frame";
import { extentOf } from "./data-table-recipe-helpers";

/** Orders taken in one hour of each weekday, Monday first: the API's `order-heatmap` dataset. */
type HourRow = OrderHourRow;

/** The API's dataset of the ten opening hours. */
const HOURS_DATASET = "order-heatmap";
const HOUR_COUNT = 10;

const DAYS: readonly string[] = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** A row's id: its hour. */
function getHourId(row: HourRow): string {
  return row.hour;
}

/**
 * The columns on one heat scale for the whole grid, so a tint means the same number in every column: the renderer picks
 * one of five tints from where each value sits between `min` and `max`.
 */
function columnsOn(extent: { readonly min: number; readonly max: number }): readonly DataTableColumnDef<HourRow>[] {
  const heat: CellRendererSpec<HourRow> = cellRenderer<HourRow, "heatmap">("heatmap", {
    min: extent.min,
    max: extent.max,
    format: { maximumFractionDigits: 0 },
  });
  return [
    { accessorKey: "hour", header: "Hour", size: 90 },
    ...DAYS.map((day, index): DataTableColumnDef<HourRow> => ({
      id: day,
      header: day,
      size: 72,
      accessorFn: (row: HourRow): number => itemAt(row.days, index, 0),
      cell: analyticsCell(heat),
      meta: { align: "end", label: day },
    })),
  ];
}

/** The scale's ends: the fewest and the most orders in any hour, the key figures the API keeps with the dataset. */
function extentFrom(meta: ShowcaseDatasetMeta): { readonly min: number; readonly max: number } {
  return extentOf(
    showcaseKpisOf(meta.kpis)
      .map(({ value }): number | null => value.current)
      .filter((current: number | null): current is number => current !== null),
  );
}

/** Compact rows, so the whole week fits the frame, and every hour in one read (the table has no pager). */
const INITIAL_STATE: Partial<GridState> = {
  density: "compact",
  pagination: { kind: "offset", pageIndex: 0, pageSize: HOUR_COUNT },
};

/**
 * Recipe: a heatmap. The API keeps the grid's extent with the dataset, so the scale never depends on the rows in view;
 * the kit's heatmap renderer tints each cell by
 * where its number sits in it, in token tones that hold in light and dark mode, and names the level for screen readers.
 */
export function DataTableRecipeHeatmap(): React.JSX.Element {
  const source = useShowcaseDatasetSource(HOURS_DATASET, OrderHourRowSchema);
  const meta = useShowcaseDatasetMeta(HOURS_DATASET);
  const columns = React.useMemo((): readonly DataTableColumnDef<HourRow>[] => columnsOn(extentFrom(meta)), [meta]);
  return (
    <DataTableFrame title="Orders by hour" description="Each weekday's orders in each opening hour; darker is busier.">
      <DataTable
        source={source}
        columns={columns}
        getRowId={getHourId}
        aria-label="Orders by hour"
        initialState={INITIAL_STATE}
      />
    </DataTableFrame>
  );
}
