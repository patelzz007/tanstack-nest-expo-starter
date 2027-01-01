import {
  DataTable,
  expanding,
  globalSearch,
  sorting,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridState,
} from "@repo/ui/components/data-table";
import type * as React from "react";

import { NUMERIC_META } from "./data-table-sample";

/** One entry of the proposal's outline. A chapter holds the sections under it. */
interface OutlineNode {
  readonly id: string;
  readonly title: string;
  readonly pages: number;
  readonly owner: string;
  readonly children?: readonly OutlineNode[];
}

const OUTLINE: readonly OutlineNode[] = [
  {
    id: "front",
    title: "Front matter",
    pages: 12,
    owner: "Eddie Lake",
    children: [
      { id: "front-cover", title: "Cover page", pages: 1, owner: "Eddie Lake" },
      { id: "front-contents", title: "Table of contents", pages: 2, owner: "Eddie Lake" },
      { id: "front-summary", title: "Executive summary", pages: 9, owner: "Sarah Chen" },
    ],
  },
  {
    id: "approach",
    title: "Technical approach",
    pages: 41,
    owner: "Jamik Tashpulatov",
    children: [
      { id: "approach-design", title: "Design", pages: 14, owner: "Jamik Tashpulatov" },
      {
        id: "approach-architecture",
        title: "System architecture",
        pages: 27,
        owner: "Maya Johnson",
        children: [
          { id: "approach-architecture-api", title: "API documentation", pages: 12, owner: "Raj Patel" },
          { id: "approach-architecture-security", title: "Security and data protection", pages: 15, owner: "Leila Ahmadi" },
        ],
      },
    ],
  },
  { id: "pricing", title: "Financial projections", pages: 16, owner: "Maya Johnson" },
];

/** A node's stable id. */
function getNodeId(node: OutlineNode): string {
  return node.id;
}

/** A node's children, which the table draws under it. */
function getChildren(node: OutlineNode): readonly OutlineNode[] | undefined {
  return node.children;
}

// `expanding()` puts the toggle and the indent on the first column.
const COLUMNS: readonly DataTableColumnDef<OutlineNode>[] = [
  { accessorKey: "title", header: "Section", size: 340 },
  { accessorKey: "pages", header: "Pages", size: 100, meta: NUMERIC_META },
  { accessorKey: "owner", header: "Owner", size: 200 },
];

/**
 * The search looks at every level and keeps the chapters above a match, so the match stays in its place in the outline.
 * It is TanStack's `filterFromLeafRows` option, set by a small feature of this example's own.
 */
const SEARCH_FROM_LEAVES: DataTableFeature = {
  id: "searchFromLeaves",
  requires: ["globalSearch"],
  tableFeatures: {},
  tableOptions: { filterFromLeafRows: true },
};

const FEATURES = [globalSearch(), SEARCH_FROM_LEAVES, sorting(), expanding()];

/** Every branch open to start with. */
const INITIAL_STATE: Partial<GridState> = { expanded: true };

/**
 * Rows that hold rows. Sorting orders each level on its own, so a child never leaves its parent, and the toolbar's
 * button opens or closes every branch at once. Search for "API": the match keeps the chapters above it.
 */
export function DataTable21Example(): React.JSX.Element {
  return (
    <DataTable
      data={OUTLINE}
      columns={COLUMNS}
      getRowId={getNodeId}
      getSubRows={getChildren}
      aria-label="Proposal outline"
      features={FEATURES}
      initialState={INITIAL_STATE}
    />
  );
}
