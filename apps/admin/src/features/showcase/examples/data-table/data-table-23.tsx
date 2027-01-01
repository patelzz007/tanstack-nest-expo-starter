import {
  DataTable,
  detailPanel,
  pagination,
  sorting,
  type DataTableColumnDef,
  type GridRowRender,
  type GridState,
} from "@repo/ui/components/data-table";
import type * as React from "react";

import {
  DOCUMENT_SECTIONS,
  getSectionId,
  SECTION_COLUMN_DEFS,
  SECTION_FIRST_PAGE,
  SECTION_PAGE_SIZES,
  type DocumentSection,
} from "./data-table-sample";

/** One saved revision of a section. */
interface Revision {
  readonly id: string;
  readonly version: string;
  readonly author: string;
  readonly change: string;
}

const CHANGES: readonly string[] = ["First draft", "Reviewer comments addressed", "Shortened to fit the limit"];

/** Sample revisions: three per section, written by the section's reviewer. */
function revisionsOf(section: DocumentSection): readonly Revision[] {
  return CHANGES.map((change, index) => ({
    id: `${section.id}-r${String(index + 1)}`,
    version: `v${String(index + 1)}`,
    author: section.reviewer,
    change,
  }));
}

/** A revision's stable id. */
function getRevisionId(revision: Revision): string {
  return revision.id;
}

const REVISION_COLUMNS: readonly DataTableColumnDef<Revision>[] = [
  { accessorKey: "version", header: "Version", size: 100 },
  { accessorKey: "change", header: "Change", size: 320 },
  { accessorKey: "author", header: "Author", size: 200 },
];

/** The inner table sorts on its own, and starts compact. */
const REVISION_FEATURES = [sorting()];
const REVISION_STATE: Partial<GridState> = { density: "compact" };

/** A section's revisions in a table of their own: the same component, given the child rows. */
function Revisions({ section }: { readonly section: DocumentSection }): React.JSX.Element {
  return (
    <div className="p-3">
      <DataTable
        data={revisionsOf(section)}
        columns={REVISION_COLUMNS}
        getRowId={getRevisionId}
        aria-label={`Revisions of ${section.header}`}
        features={REVISION_FEATURES}
        initialState={REVISION_STATE}
      />
    </div>
  );
}

/** A row's panel. The render is called for any row type, so the section is found by the row's id. */
const renderRevisions: GridRowRender = (row) =>
  DOCUMENT_SECTIONS.filter((each): boolean => each.id === row.id).map((section): React.JSX.Element => (
    <Revisions key={section.id} section={section} />
  ));

const FEATURES = [detailPanel({ render: renderRevisions }), pagination({ pageSizes: SECTION_PAGE_SIZES })];

/** Open a section to see its revisions in a table of their own, with their own columns and sort. */
export function DataTable23Example(): React.JSX.Element {
  return (
    <DataTable
      data={DOCUMENT_SECTIONS}
      columns={SECTION_COLUMN_DEFS}
      getRowId={getSectionId}
      aria-label="Proposal sections"
      features={FEATURES}
      initialState={SECTION_FIRST_PAGE}
    />
  );
}
