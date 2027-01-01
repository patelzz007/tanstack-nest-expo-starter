// The pagination feature (spec §5.2, Phase 2.1 and 2.3). TanStack's row pagination pages local rows; on a server
// table TanStack does not page (`manualPagination`), the query carries the page and the server answers with it.
// Offset pages and cursor pages both work, the pager remembering the cursors it passed to go back. A server that does
// not count has no last page. The pager sits in the footer.

import { GRID_MAX_PAGE_SIZE } from "@repo/contracts";
import { gridWarning } from "@repo/ui-kit-logic";
import { DataTablePager } from "@repo/ui/components/data-table/pagination/data-table-pager";
import { createPaginatedRowModel, rowPaginationFeature } from "@tanstack/react-table";
import { z } from "zod";

import { type GridFeature, type GridFeatureContext, localisedGridFeature } from "../../grid-feature";
import { DEFAULT_PAGINATION_LABELS, type PaginationLabels } from "./pagination-labels";

/** The page sizes offered when a grid does not say. */
export const DEFAULT_PAGE_SIZES: readonly number[] = [10, 25, 50, 100];

const PageSizesSchema = z.array(z.number().int().min(1).max(GRID_MAX_PAGE_SIZE)).min(1);

/** How the pagination feature behaves. */
export interface PaginationOptions {
  /** The sizes the page-size select offers; `[10, 25, 50, 100]` by default. The page size itself is state. */
  readonly pageSizes?: readonly number[];
  readonly labels?: Partial<PaginationLabels>;
}

/** What the pagination feature tells the rest of the grid. */
export interface PaginationConfig {
  readonly pageSizes: readonly number[];
  readonly labels: PaginationLabels;
}

declare module "../../grid-types" {
  interface GridFeatureConfig {
    readonly pagination?: PaginationConfig;
  }
}

/** Says that the page sizes given cannot be used. */
function warnAboutSizes({ warnings }: GridFeatureContext): undefined {
  warnings.warn(
    gridWarning(
      "invalid-option",
      "pagination.pageSizes",
      `Page sizes are whole numbers from 1 to ${String(GRID_MAX_PAGE_SIZE)}; the default sizes are used.`,
    ),
  );
  return undefined;
}

/** Pages of rows, by offset or by cursor, with the pager in the footer. */
export function pagination(options: PaginationOptions = {}): GridFeature {
  const parsed = PageSizesSchema.safeParse(options.pageSizes ?? DEFAULT_PAGE_SIZES);
  const pageSizes = parsed.success ? parsed.data : DEFAULT_PAGE_SIZES;
  return localisedGridFeature(
    (pack): PaginationLabels => ({ ...(pack?.pagination ?? DEFAULT_PAGINATION_LABELS), ...options.labels }),
    (labels: PaginationLabels): GridFeature => ({
      id: "pagination",
      requires: [],
      tableFeatures: { rowPaginationFeature, paginatedRowModel: createPaginatedRowModel() },
      config: { pagination: { pageSizes, labels } },
      ...(parsed.success ? {} : { setup: warnAboutSizes }),
      slots: {
        footer: (view) => <DataTablePager view={view} labels={labels} pageSizes={pageSizes} />,
      },
    }),
  );
}
