import { DataTable, rowReorder, type GridRowMoveCommand } from "@repo/ui/components/data-table";
import * as React from "react";

import { type ShowcaseRowWrite, useShowcaseRowCommands } from "@/features/showcase/application/showcase-dataset-source";
import { orderedByDefault, useOrderedShowcaseSource } from "@/features/showcase/application/showcase-ordered-source";

import { getSectionId, SECTION_COLUMN_DEFS, useSectionsSource } from "./data-table-sample";

/** The API's dataset of six sections in a manual order: each row's place is its `order`, which only a move changes. */
export const ORDERED_SECTIONS_DATASET = "section-order";

/** The rows in their manual order: the API sorts by each row's place, which the table does not show. */
const MANUAL_ORDER = orderedByDefault("order");

/**
 * The write a move command makes: the row put just before `beforeRowId`, or last when that is `null`. The API numbers
 * every place again, so the order means the same whatever is on screen.
 */
export function moveWrites(move: GridRowMoveCommand): readonly ShowcaseRowWrite[] {
  return [{ kind: "move", datasetId: ORDERED_SECTIONS_DATASET, rowId: move.rowId, beforeRowId: move.beforeRowId, version: null }];
}

/**
 * Drag a row by its grip, or use its Move up and Move down buttons, or focus the grip and use Space and the arrow keys.
 * Each move is a command the API carries out (`POST /showcase-datasets/section-order/rows/:rowId/move`); the table
 * then reads the rows again in their new order.
 */
export function DataTable7Example(): React.JSX.Element {
  const source = useOrderedShowcaseSource(useSectionsSource(ORDERED_SECTIONS_DATASET), MANUAL_ORDER);
  const port = useShowcaseRowCommands(moveWrites);

  const features = React.useMemo(() => [rowReorder({ port, rowLabel: (row): string => row.getValue<string>("header") })], [port]);

  return (
    <DataTable
      source={source}
      columns={SECTION_COLUMN_DEFS}
      getRowId={getSectionId}
      aria-label="Proposal sections in order"
      features={features}
    />
  );
}
