// The sample the DataTable examples share: a proposal's document sections, schema first with the type derived
// from it, so every example works on the same rows and differs only in the table feature it shows. The rows are the
// API's (#51): each example reads them through `useSectionsTable`, and the server sorts, filters, searches and pages.

import { Badge } from "@repo/ui-native/components/badge";
import type { DataTableColumn, DataTableFilter } from "@repo/ui-native/components/data-table";
import CircleCheckIcon from "lucide-react-native/icons/circle-check";
import CircleDashedIcon from "lucide-react-native/icons/circle-dashed";
import * as React from "react";
import { z } from "zod";

import { type ShowcaseTableSource, useShowcaseTable } from "../showcase-table-source";

const sectionStatusSchema = z.enum(["Done", "In Process"]);
export type SectionStatus = z.output<typeof sectionStatusSchema>;

const documentSectionSchema = z.object({
  id: z.number().int().positive(),
  header: z.string().min(1),
  type: z.string().min(1),
  status: sectionStatusSchema,
  target: z.number(),
  limit: z.number(),
  reviewer: z.string(),
});

export type DocumentSection = z.output<typeof documentSectionSchema>;

/** The sections live in the API (`mobile-sections`): it sorts, filters, searches and pages them (#51). */
export const SECTIONS_DATASET = "mobile-sections";

/** How a row from the API is read: the schema drops any field the example does not show. A module constant. */
export const SECTION_ROWS = documentSectionSchema;

/** The sections' read, facet, command and export ports, for a table's props. */
export function useSectionsTable(): ShowcaseTableSource<DocumentSection> {
  return useShowcaseTable(SECTIONS_DATASET, SECTION_ROWS);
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
