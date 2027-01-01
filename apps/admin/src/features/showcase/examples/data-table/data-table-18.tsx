import type { GridPage, GridQuery } from "@repo/contracts";
import {
  consoleGridWarnings,
  createGridFieldCatalog,
  runGridQuery,
  type GridFieldCatalog,
  type GridLoadError,
  type GridResult,
} from "@repo/ui-kit-logic";
import { DataTable, filtering, globalSearch, pagination, sorting, type GridQueryPort } from "@repo/ui/components/data-table";
import type * as React from "react";

import { DataTableFrame } from "./data-table-frame";
import {
  DOCUMENT_SECTIONS,
  getSectionId,
  SECTION_COLUMN_DEFS,
  SECTION_FIRST_PAGE,
  SECTION_PAGE_SIZES,
  STATUS_FILTER_EDITOR,
  TYPE_FILTER_EDITOR,
  type DocumentSection,
} from "./data-table-sample";

/**
 * The pretend server's fields: what it can filter, sort and search, as an endpoint's field policy says. The search
 * reads the section's title and its reviewer only.
 */
export const SECTION_FIELDS: GridFieldCatalog<DocumentSection> = createGridFieldCatalog<DocumentSection>(
  [
    { id: "header", kind: "text", label: "Section", read: (section) => section.header },
    { id: "type", kind: "enum", label: "Type", read: (section) => section.type, searchable: false },
    { id: "status", kind: "enum", label: "Status", read: (section) => section.status, searchable: false },
    { id: "target", kind: "number", label: "Target", read: (section) => section.target },
    { id: "limit", kind: "number", label: "Limit", read: (section) => section.limit },
    { id: "reviewer", kind: "text", label: "Reviewer", read: (section) => section.reviewer },
  ],
  consoleGridWarnings,
);

/**
 * What a list endpoint does with a grid query: filter, search and sort every section, then cut out one page and count
 * the matches. A real page sends the query to its API instead.
 */
export function answerSectionsQuery(query: GridQuery): GridResult<GridPage<DocumentSection>, GridLoadError> {
  return runGridQuery(DOCUMENT_SECTIONS, query, SECTION_FIELDS);
}

/** How long the pretend server takes to answer. */
const LATENCY_MS = 300;

/** Waits as a request over the network would, and stops waiting when the grid cancels the request. */
function networkDelay(signal: AbortSignal | undefined): Promise<void> {
  return new Promise<void>((resolve): void => {
    const timer = setTimeout(resolve, LATENCY_MS);
    signal?.addEventListener("abort", (): void => {
      clearTimeout(timer);
      resolve();
    });
  });
}

/**
 * The read port over the pretend server. The grid sends a `GridQuery` (page, sort, filter tree and search) and shows
 * the page that comes back. A failure is returned as a result, never thrown. At module scope: a new port reloads.
 * An app makes this port from its endpoint with `@repo/query`'s `createGridQueryAdapter` (the web todos page does),
 * which adds the cache, cancellation and retry; the showcase has no API, so a function answers in its place.
 */
export const SECTIONS_SOURCE: GridQueryPort<DocumentSection> = {
  capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
  load: async (query, { signal }) => {
    await networkDelay(signal);
    return answerSectionsQuery(query);
  },
};

/** A search, two filters, sorting and a pager; with a `source`, each one changes the query, not the rows. */
const FEATURES = [
  globalSearch(),
  filtering({ columns: { status: STATUS_FILTER_EDITOR, type: TYPE_FILTER_EDITOR } }),
  sorting(),
  pagination({ pageSizes: SECTION_PAGE_SIZES }),
];

/**
 * A server table holds one page. The page, its size, the sort, the filters and the search make one `GridQuery`, which
 * the table sends through its read port whenever one of them changes; an answer to an older query is never shown over
 * a newer one. Here a function answers in place of the server.
 */
export function DataTable18Example(): React.JSX.Element {
  return (
    <DataTableFrame title="Proposal sections" description="Each page is asked for from a pretend server.">
      <DataTable
        source={SECTIONS_SOURCE}
        columns={SECTION_COLUMN_DEFS}
        getRowId={getSectionId}
        aria-label="Proposal sections"
        features={FEATURES}
        initialState={SECTION_FIRST_PAGE}
      />
    </DataTableFrame>
  );
}
