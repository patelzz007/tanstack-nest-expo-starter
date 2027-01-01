import {
  DocumentSectionRowSchema,
  type DocumentSectionRow,
  type SectionStatus,
  SectionStatusSchema,
} from "@repo/contracts/showcase";
import { Badge } from "@repo/ui/components/badge";
import type {
  DataTableColumnDef,
  GridColumnFilterEditor,
  GridColumnMeta,
  GridQueryPort,
  GridState,
} from "@repo/ui/components/data-table";
import { CircleCheck, CircleDashed } from "lucide-react";
import type * as React from "react";

import { useShowcaseDatasetSource } from "@/features/showcase/application/showcase-dataset-source";

// The sample the DataTable examples share: a proposal's document sections. The rows live in the API
// (`/showcase-datasets/document-sections`, #51: sorting, filtering and search always run on the server), with their
// schema in `@repo/contracts/showcase`, so every example reads the same rows and differs only in the table feature it
// shows.

/** A proposal section, as the API serves it. */
export type DocumentSection = DocumentSectionRow;
export type { SectionStatus };

/** The API's dataset of the proposal's twenty sections. */
export const SECTIONS_DATASET = "document-sections";
/** The first three sections only: `document-sections-3`. */
export const FIRST_THREE_SECTIONS = "document-sections-3";
/** The first five sections only. */
export const FIRST_FIVE_SECTIONS = "document-sections-5";
/** The first eight sections only. (The API also serves the first 6 and 12, for the examples still to move.) */
export const FIRST_EIGHT_SECTIONS = "document-sections-8";
/** The same dataset with no rows, for the empty-table examples. */
export const NO_SECTIONS_DATASET = "document-sections-0";
/** How many sections the proposal has. */
export const SECTION_COUNT = 20;

/**
 * The read port of a sections dataset (the twenty by default): the table sends its sort, filter, search and page to
 * the API and shows the page that comes back.
 */
export function useSectionsSource(datasetId: string = SECTIONS_DATASET): GridQueryPort<DocumentSection> {
  return useShowcaseDatasetSource(datasetId, DocumentSectionRowSchema);
}

/**
 * The twenty sections inline, for the examples that still change their rows in the browser (3, 4, 7, 26 and 29: they
 * add, delete and move rows, which the API cannot do yet) and the Spreadsheet (6), until each reads the API too. Every
 * other example reads `document-sections` from the API.
 */
export const DOCUMENT_SECTIONS: readonly DocumentSection[] = DocumentSectionRowSchema.array().parse([
  { id: "s-1", header: "Cover page", type: "Cover page", status: "In Process", target: 18, limit: 5, reviewer: "Eddie Lake" },
  {
    id: "s-2",
    header: "Table of contents",
    type: "Technical content",
    status: "Done",
    target: 29,
    limit: 24,
    reviewer: "Eddie Lake",
  },
  { id: "s-3", header: "Executive summary", type: "Narrative", status: "Done", target: 10, limit: 13, reviewer: "Eddie Lake" },
  {
    id: "s-4",
    header: "Technical approach",
    type: "Narrative",
    status: "Done",
    target: 27,
    limit: 23,
    reviewer: "Jamik Tashpulatov",
  },
  { id: "s-5", header: "Design", type: "Narrative", status: "In Process", target: 2, limit: 16, reviewer: "Jamik Tashpulatov" },
  {
    id: "s-6",
    header: "Capabilities",
    type: "Narrative",
    status: "In Process",
    target: 20,
    limit: 8,
    reviewer: "Jamik Tashpulatov",
  },
  {
    id: "s-7",
    header: "Integration with existing systems",
    type: "Narrative",
    status: "In Process",
    target: 19,
    limit: 21,
    reviewer: "Jamik Tashpulatov",
  },
  {
    id: "s-8",
    header: "Innovation and advantages",
    type: "Narrative",
    status: "Done",
    target: 25,
    limit: 26,
    reviewer: "Sarah Chen",
  },
  {
    id: "s-9",
    header: "Overview of the solution",
    type: "Technical content",
    status: "Done",
    target: 7,
    limit: 23,
    reviewer: "Sarah Chen",
  },
  {
    id: "s-10",
    header: "Algorithms and machine learning",
    type: "Narrative",
    status: "Done",
    target: 30,
    limit: 28,
    reviewer: "Raj Patel",
  },
  {
    id: "s-11",
    header: "Communication protocols",
    type: "Narrative",
    status: "Done",
    target: 9,
    limit: 31,
    reviewer: "Raj Patel",
  },
  { id: "s-12", header: "Past performance", type: "Narrative", status: "Done", target: 22, limit: 33, reviewer: "Leila Ahmadi" },
  {
    id: "s-13",
    header: "Security and data protection",
    type: "Narrative",
    status: "In Process",
    target: 6,
    limit: 36,
    reviewer: "Leila Ahmadi",
  },
  {
    id: "s-14",
    header: "Cost-benefit analysis",
    type: "Plain language",
    status: "Done",
    target: 14,
    limit: 38,
    reviewer: "Carlos Rodriguez",
  },
  {
    id: "s-15",
    header: "System architecture",
    type: "Technical content",
    status: "In Process",
    target: 24,
    limit: 18,
    reviewer: "Maya Johnson",
  },
  {
    id: "s-16",
    header: "Risk management plan",
    type: "Narrative",
    status: "Done",
    target: 15,
    limit: 22,
    reviewer: "Carlos Rodriguez",
  },
  {
    id: "s-17",
    header: "Compliance documentation",
    type: "Legal",
    status: "In Process",
    target: 31,
    limit: 27,
    reviewer: "Sarah Chen",
  },
  {
    id: "s-18",
    header: "API documentation",
    type: "Technical content",
    status: "Done",
    target: 8,
    limit: 12,
    reviewer: "Raj Patel",
  },
  {
    id: "s-19",
    header: "Interface mockups",
    type: "Visual",
    status: "In Process",
    target: 19,
    limit: 25,
    reviewer: "Leila Ahmadi",
  },
  {
    id: "s-20",
    header: "Financial projections",
    type: "Financial",
    status: "Done",
    target: 16,
    limit: 20,
    reviewer: "Maya Johnson",
  },
]);

/** A row's stable id. Selection, editing, reordering and expansion all address rows by it. */
export function getSectionId(section: DocumentSection): string {
  return section.id;
}

/** Typed or pasted text as a page count, or `undefined` to refuse it. */
export function parsePageCount(raw: string): number | undefined {
  const pages = Number(raw);
  return raw.trim() !== "" && Number.isInteger(pages) && pages >= 0 ? pages : undefined;
}

/** Five rows a page, so every example fits its frame. */
const SECTION_PAGE_SIZE = 5;

const SECTION_TYPES: readonly string[] = [
  "Narrative",
  "Technical content",
  "Legal",
  "Financial",
  "Visual",
  "Plain language",
  "Cover page",
];

/** How a section's status looks: the example decides, the table only renders it. */
export function SectionStatusBadge({ status }: { readonly status: SectionStatus }): React.JSX.Element {
  return status === "Done" ? (
    <Badge variant="success-light" className="gap-1">
      <CircleCheck aria-hidden="true" />
      Done
    </Badge>
  ) : (
    <Badge variant="warning-light" className="gap-1">
      <CircleDashed aria-hidden="true" />
      In Process
    </Badge>
  );
}

/** The page sizes the examples' pagers offer: five rows a page, so every example fits its frame. */
export const SECTION_PAGE_SIZES: readonly number[] = [SECTION_PAGE_SIZE, 10, 20];

/** Every section on one page, for a table without a pager: the API sends the whole dataset at once. */
export const EVERY_SECTION: Partial<GridState> = {
  pagination: { kind: "offset", pageIndex: 0, pageSize: SECTION_COUNT },
};

/** Where every paged example starts: the first page of five rows. Pass it as `initialState`. */
export const SECTION_FIRST_PAGE: Partial<GridState> = {
  pagination: { kind: "offset", pageIndex: 0, pageSize: SECTION_PAGE_SIZE },
};

/** The status filter, a choice of one, for `filtering({ columns })`. */
export const STATUS_FILTER_EDITOR: GridColumnFilterEditor = {
  kind: "select",
  label: "Status",
  options: SectionStatusSchema.options.map((status) => ({ value: status, label: status })),
};

/** The section-type filter, any number of choices, for `filtering({ columns })`. */
export const TYPE_FILTER_EDITOR: GridColumnFilterEditor = {
  kind: "multi-select",
  label: "Section type",
  options: SECTION_TYPES.map((type) => ({ value: type, label: type })),
};

/** Figures sit at the end of their column, under a header that ends there too. */
export const NUMERIC_META: GridColumnMeta = { align: "end" };

/**
 * The columns most examples show, on the new DataTable. A module constant: the engine rebuilds its columns whenever
 * this array changes.
 */
export const SECTION_COLUMN_DEFS: readonly DataTableColumnDef<DocumentSection>[] = [
  {
    accessorKey: "header",
    header: "Section",
    size: 260,
    enableHiding: false,
    cell: ({ row }): React.JSX.Element => <span className="font-medium">{row.original.header}</span>,
  },
  { accessorKey: "type", header: "Type", size: 170 },
  {
    accessorKey: "status",
    header: "Status",
    size: 140,
    cell: ({ row }): React.JSX.Element => <SectionStatusBadge status={row.original.status} />,
  },
  { accessorKey: "target", header: "Target", size: 120, meta: NUMERIC_META },
  { accessorKey: "limit", header: "Limit", size: 120, meta: NUMERIC_META },
  { accessorKey: "reviewer", header: "Reviewer", size: 180 },
];
