import { type ProposalSectionRow, ProposalSectionRowSchema } from "@repo/contracts/showcase";
import {
  DataTable,
  expanding,
  globalSearch,
  sorting,
  type DataTableColumnDef,
  type GridState,
} from "@repo/ui/components/data-table";
import type * as React from "react";

import { useShowcaseDatasetSource } from "@/features/showcase/application/showcase-dataset-source";
import { orderedByDefault, useOrderedShowcaseSource } from "@/features/showcase/application/showcase-ordered-source";

import { NUMERIC_META } from "./data-table-sample";

/** The API's outline of a proposal: three chapters and the sections under them, as tree rows. */
const OUTLINE_DATASET = "proposal-outline";

/** The outline's own order, until a header asks for another. */
const OUTLINE_ORDER = orderedByDefault("position");

/** A section's stable id. */
function getSectionId(section: ProposalSectionRow): string {
  return section.id;
}

// `expanding()` puts the toggle and the indent on the first column.
const COLUMNS: readonly DataTableColumnDef<ProposalSectionRow>[] = [
  { accessorKey: "title", header: "Section", size: 340 },
  { accessorKey: "pages", header: "Pages", size: 100, meta: NUMERIC_META },
  { accessorKey: "owner", header: "Owner", size: 200 },
];

/**
 * The search runs on the API through every level (#51, D3): a section that matches keeps the chapters above it, muted,
 * so the match stays in its place in the outline, and each level is sorted on its own.
 */
const FEATURES = [globalSearch(), sorting(), expanding()];

/** Every branch open to start with. */
const INITIAL_STATE: Partial<GridState> = { expanded: true };

/**
 * Rows that hold rows, read from the API a level at a time: a branch's sections come when it opens. Sorting orders
 * each level on its own, so a child never leaves its parent, and the toolbar's button opens or closes every branch at
 * once. Search for "API": the match keeps the chapters above it.
 */
export function DataTable21Example(): React.JSX.Element {
  const source = useOrderedShowcaseSource(useShowcaseDatasetSource(OUTLINE_DATASET, ProposalSectionRowSchema), OUTLINE_ORDER);
  return (
    <DataTable
      source={source}
      columns={COLUMNS}
      getRowId={getSectionId}
      aria-label="Proposal outline"
      features={FEATURES}
      initialState={INITIAL_STATE}
    />
  );
}
