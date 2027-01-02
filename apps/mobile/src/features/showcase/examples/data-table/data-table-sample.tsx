// The sample the DataTable examples share: a proposal's document sections, read by @repo/contracts' schema, so every
// example works on the same rows and differs only in the table feature it shows. The rows are the API's (#51): each
// example reads them through `useSectionsTable`, and the server sorts, filters, searches and pages.

import { type MobileSectionRow, MobileSectionRowSchema, type MobileSectionStatus } from "@repo/contracts/showcase/mobile";
import { Badge } from "@repo/ui-native/components/badge";
import type { DataTableColumn, DataTableFilter } from "@repo/ui-native/components/data-table";
import CircleCheckIcon from "lucide-react-native/icons/circle-check";
import CircleDashedIcon from "lucide-react-native/icons/circle-dashed";
import * as React from "react";

import { type ShowcaseTableSource, useShowcaseTable } from "../showcase-table-source";

export type SectionStatus = MobileSectionStatus;

/** A section as the API sends one (`mobile-sections`). */
export type DocumentSection = MobileSectionRow;

/** The sections live in the API (`mobile-sections`): it sorts, filters, searches and pages them (#51). */
export const SECTIONS_DATASET = "mobile-sections";

/** The sections' read, facet, command and export ports, for a table's props. */
export function useSectionsTable(): ShowcaseTableSource<DocumentSection> {
  return useShowcaseTable(SECTIONS_DATASET, MobileSectionRowSchema);
}

export const STATUS_FILTER: DataTableFilter = {
  key: "status",
  label: "Status",
  options: [
    { value: "Done", label: "Done" },
    { value: "In Process", label: "In Process" },
  ],
};

export const TYPE_FILTER: DataTableFilter = {
  key: "type",
  label: "Section type",
  options: ["Narrative", "Technical content", "Legal", "Financial", "Visual", "Plain language", "Cover page"].map(
    (type: string): { readonly value: string; readonly label: string } => ({
      value: type,
      label: type,
    }),
  ),
};

/** How a section's status looks: the example decides, the table only renders it. */
export function SectionStatusBadge({ status }: { readonly status: SectionStatus }): React.JSX.Element {
  return status === "Done" ? (
    <Badge label="Done" tone="success" variant="light" size="sm" icon={CircleCheckIcon} />
  ) : (
    <Badge label="In Process" tone="warning" variant="light" size="sm" icon={CircleDashedIcon} />
  );
}

/** A section's stable id, which the table tracks rows by, so a tick and an edit follow a row through a sort. */
export function sectionId(section: DocumentSection): string {
  return String(section.id);
}

/** The columns most examples show. A module constant: a new array on every render would reset the table. */
export const SECTION_COLUMNS: readonly DataTableColumn<DocumentSection>[] = [
  { id: "header", header: "Section", width: "lg", enableHiding: false, value: (row: DocumentSection): string => row.header },
  { id: "type", header: "Type", value: (row: DocumentSection): string => row.type },
  {
    id: "status",
    header: "Status",
    value: (row: DocumentSection): string => row.status,
    cell: (row: DocumentSection): React.JSX.Element => <SectionStatusBadge status={row.status} />,
  },
  { id: "target", header: "Target", width: "sm", align: "end", value: (row: DocumentSection): number => row.target },
  { id: "limit", header: "Limit", width: "sm", align: "end", value: (row: DocumentSection): number => row.limit },
  { id: "reviewer", header: "Reviewer", value: (row: DocumentSection): string => row.reviewer },
];
