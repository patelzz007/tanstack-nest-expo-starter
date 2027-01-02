import { gridOk, type GridQueryPort } from "@repo/ui-kit-logic";
import { DataTable } from "@repo/ui-native/components/data-table";
import * as React from "react";

import { type DocumentSection, SECTION_COLUMNS, useSectionsTable } from "./data-table-sample";

const PAGE_SIZE = 4;

/** A section with its place on the page it came in. */
export interface PlacedSection extends DocumentSection {
  readonly place: number;
}

/** The same rows, each with its place on its page: what a table tracks when it tracks rows by position. */
export function byPlace(source: GridQueryPort<DocumentSection>): GridQueryPort<PlacedSection> {
  return {
    capabilities: source.capabilities,
    load: async (query, options) => {
      const result = await source.load(query, options);
      return result.ok
        ? gridOk({ ...result.value, rows: result.value.rows.map((row, place): PlacedSection => ({ ...row, place })) })
        : result;
    },
  };
}

/** A row's place on its page, used as if it were its id. */
function placeAsId(row: PlacedSection): string {
  return String(row.place);
}

// Rows tracked by position: tick a row, sort, and the tick lands on whichever row moved to that place.
export function DataTableDont1Example(): React.JSX.Element {
  const { source } = useSectionsTable();
  const placed = React.useMemo((): GridQueryPort<PlacedSection> => byPlace(source), [source]);
  return <DataTable source={placed} getRowId={placeAsId} columns={SECTION_COLUMNS} pageSize={PAGE_SIZE} checkbox />;
}
