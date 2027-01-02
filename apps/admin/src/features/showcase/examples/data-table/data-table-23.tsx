import type { GridFilterGroup } from "@repo/contracts";
import { DocumentSectionRowSchema, type SectionRevisionRow, SectionRevisionRowSchema } from "@repo/contracts/showcase";
import {
  DataTable,
  detailPanel,
  pagination,
  sorting,
  type DataTableColumnDef,
  type GridRowRender,
  type GridState,
} from "@repo/ui/components/data-table";
import * as React from "react";

import { useShowcaseDatasetSource } from "@/features/showcase/application/showcase-dataset-source";
import { useScopedShowcaseSource } from "@/features/showcase/application/showcase-scoped-source";

import {
  useSectionsSource,
  getSectionId,
  SECTION_COLUMN_DEFS,
  SECTION_FIRST_PAGE,
  SECTION_PAGE_SIZES,
  type DocumentSection,
} from "./data-table-sample";

/** One saved revision of a section: the API's `section-revisions` dataset, three per section. */
type Revision = SectionRevisionRow;

/** The API's dataset of every section's revisions. */
const REVISIONS_DATASET = "section-revisions";

/** The revisions of one section: those whose `sectionId` is its id. */
export function revisionsScope(sectionId: string): GridFilterGroup {
  return {
    kind: "group",
    combinator: "and",
    children: [{ kind: "condition", field: "sectionId", operator: "eq", value: sectionId }],
  };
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

/** A section's revisions in a table of their own: the same component, reading that section's rows from the API. */
function Revisions({ section }: { readonly section: DocumentSection }): React.JSX.Element {
  const scope = React.useMemo((): GridFilterGroup => revisionsScope(section.id), [section.id]);
  const source = useScopedShowcaseSource(useShowcaseDatasetSource(REVISIONS_DATASET, SectionRevisionRowSchema), scope);
  return (
    <div className="p-3">
      <DataTable
        source={source}
        columns={REVISION_COLUMNS}
        getRowId={getRevisionId}
        aria-label={`Revisions of ${section.header}`}
        features={REVISION_FEATURES}
        initialState={REVISION_STATE}
      />
    </div>
  );
}

/** A row's panel. The render is called for any row type, so the row the API sent (already read with its schema) is read with it again, typed. */
const renderRevisions: GridRowRender = (row): React.JSX.Element => (
  <Revisions section={DocumentSectionRowSchema.parse(row.original)} />
);

const FEATURES = [detailPanel({ render: renderRevisions }), pagination({ pageSizes: SECTION_PAGE_SIZES })];

/** Open a section to see its revisions in a table of their own, with their own columns and sort, both read from the API. */
export function DataTable23Example(): React.JSX.Element {
  const source = useSectionsSource();
  return (
    <DataTable
      source={source}
      columns={SECTION_COLUMN_DEFS}
      getRowId={getSectionId}
      aria-label="Proposal sections"
      features={FEATURES}
      initialState={SECTION_FIRST_PAGE}
    />
  );
}
