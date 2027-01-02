import type { GridQuery } from "@repo/contracts";
import { gridErr, gridOk, type GridQueryPort } from "@repo/ui-kit-logic";
import { DataTable, type DataTableEmptyState } from "@repo/ui-native/components/data-table";
import { SegmentedControl, type SegmentedOption } from "@repo/ui-native/components/segmented-control";
import * as React from "react";
import { View } from "react-native";

import { type DocumentSection, SECTION_COLUMNS, sectionId, useSectionsTable } from "./data-table-sample";

const PAGE_SIZE = 5;
const SKELETON_ROWS = 5;
/** How long the slow server takes to answer each page. */
const SLOW_MS = 1_500;

type TableState = "loaded" | "loading" | "slow" | "empty" | "error";

const STATES: readonly SegmentedOption<TableState>[] = [
  { value: "loading", label: "Load" },
  { value: "loaded", label: "Rows" },
  { value: "slow", label: "Slow" },
  { value: "empty", label: "Empty" },
  { value: "error", label: "Error" },
];

const EMPTY: DataTableEmptyState = { title: "No sections yet", description: "Sections appear here once the proposal has some." };

/**
 * The API's read port, answering as the picked state has it: never (skeleton rows), late (the rows before stay,
 * dimmed, while a sort or a page loads), with no rows, or with a failure the first time (so "Try again" reads the
 * rows). The table shows each state from its source alone.
 */
export function demoSource(real: GridQueryPort<DocumentSection>, state: TableState): GridQueryPort<DocumentSection> {
  switch (state) {
    case "loading":
      return { capabilities: real.capabilities, load: () => new Promise((): void => undefined) };
    case "empty":
      return { capabilities: real.capabilities, load: async () => gridOk({ rows: [], total: 0, nextCursor: null }) };
    case "error": {
      let failed = false;
      return {
        capabilities: real.capabilities,
        load: async (query: GridQuery, options) => {
          if (failed) {
            return real.load(query, options);
          }
          failed = true;
          return gridErr({ code: "unavailable", message: "The sections could not be loaded. Try again in a moment." });
        },
      };
    }
    case "slow":
      return {
        capabilities: real.capabilities,
        load: async (query: GridQuery, options) => {
          await new Promise((resolve): void => {
            setTimeout(resolve, SLOW_MS);
          });
          return real.load(query, options);
        },
      };
    case "loaded":
      return real;
  }
}

export function DataTable11Example(): React.JSX.Element {
  const { source } = useSectionsTable();
  const [state, setState] = React.useState<TableState>("loading");
  const shown = React.useMemo((): GridQueryPort<DocumentSection> => demoSource(source, state), [source, state]);
  return (
    <View className="w-full gap-4">
      <SegmentedControl label="Table state" options={STATES} value={state} onChange={setState} />
      <DataTable
        source={shown}
        getRowId={sectionId}
        columns={SECTION_COLUMNS}
        skeletonRows={SKELETON_ROWS}
        emptyState={EMPTY}
        pageSize={PAGE_SIZE}
        title="Loading, empty and error"
        description="Every state a fetched table goes through, from skeleton rows to an error with a retry."
      />
    </View>
  );
}
