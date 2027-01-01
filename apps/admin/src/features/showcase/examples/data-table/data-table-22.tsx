import { DocumentSectionRowSchema } from "@repo/contracts/showcase";
import { DataTable, detailPanel, pagination, type GridRowRender } from "@repo/ui/components/data-table";
import type * as React from "react";

import {
  getSectionId,
  SECTION_COLUMN_DEFS,
  SECTION_FIRST_PAGE,
  SECTION_PAGE_SIZES,
  type DocumentSection,
  useSectionsSource,
} from "./data-table-sample";

/** The fields that do not earn a column: shown only for the row the reader opens. */
function SectionDetail({ section }: { readonly section: DocumentSection }): React.JSX.Element {
  const remaining = section.limit - section.target;
  return (
    <dl className="grid gap-x-8 gap-y-2 p-4 text-sm sm:grid-cols-3">
      <div>
        <dt className="text-muted-foreground">Reviewer</dt>
        <dd className="font-medium">{section.reviewer}</dd>
      </div>
      <div>
        <dt className="text-muted-foreground">Page budget</dt>
        <dd className="font-medium tabular-nums">
          {section.target} planned of {section.limit} allowed
        </dd>
      </div>
      <div>
        <dt className="text-muted-foreground">{remaining < 0 ? "Over the limit by" : "Pages to spare"}</dt>
        <dd className="font-medium tabular-nums">{Math.abs(remaining)}</dd>
      </div>
    </dl>
  );
}

/** A row's panel. The render is called for any row type, so the row the API sent (already read with its schema) is read with it again, typed. */
const renderDetail: GridRowRender = (row): React.JSX.Element => (
  <SectionDetail section={DocumentSectionRowSchema.parse(row.original)} />
);

const FEATURES = [detailPanel({ render: renderDetail }), pagination({ pageSizes: SECTION_PAGE_SIZES })];

/** A toggle at the start of each row opens a full-width row under it. Any number of rows can be open at once. */
export function DataTable22Example(): React.JSX.Element {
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
