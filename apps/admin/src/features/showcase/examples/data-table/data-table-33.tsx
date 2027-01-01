import { DataTable, pagination, sideSheet } from "@repo/ui/components/data-table";
import type * as React from "react";

import {
  DOCUMENT_SECTIONS,
  getSectionId,
  SECTION_COLUMN_DEFS,
  SECTION_FIRST_PAGE,
  SECTION_PAGE_SIZES,
  SectionStatusBadge,
  type DocumentSection,
} from "./data-table-sample";

/** Everything about one section, laid out for a narrow panel. */
function SectionPanel({ section }: { readonly section: DocumentSection }): React.JSX.Element {
  const pagesToSpare = section.limit - section.target;
  return (
    <dl className="grid gap-4 text-sm">
      <div className="grid gap-1">
        <dt className="text-muted-foreground">Status</dt>
        <dd>
          <SectionStatusBadge status={section.status} />
        </dd>
      </div>
      <div className="grid gap-1">
        <dt className="text-muted-foreground">Type</dt>
        <dd className="font-medium">{section.type}</dd>
      </div>
      <div className="grid gap-1">
        <dt className="text-muted-foreground">Reviewer</dt>
        <dd className="font-medium">{section.reviewer}</dd>
      </div>
      <div className="grid gap-1">
        <dt className="text-muted-foreground">Page budget</dt>
        <dd className="font-medium tabular-nums">
          {section.target} planned of {section.limit} allowed (
          {pagesToSpare < 0 ? `${String(-pagesToSpare)} over` : `${String(pagesToSpare)} to spare`})
        </dd>
      </div>
    </dl>
  );
}

const FEATURES = [
  // The sheet's title is the row's name, the text of its first cell: the section's header. The render is called for
  // any row type, so the section is found by the row's id.
  sideSheet({
    render: (row) =>
      DOCUMENT_SECTIONS.filter((each): boolean => each.id === row.id).map((section): React.JSX.Element => (
        <SectionPanel key={section.id} section={section} />
      )),
  }),
  pagination({ pageSizes: SECTION_PAGE_SIZES }),
];

/**
 * The button at the end of a row opens its details in a side sheet, named by the section. Escape or the close button
 * closes it, and focus goes back to the button that opened it.
 */
export function DataTable33Example(): React.JSX.Element {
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
