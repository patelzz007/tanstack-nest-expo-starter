import {
  DataTable,
  faceting,
  filtering,
  globalSearch,
  pagination,
  sorting,
  type DataTableFeature,
  type FacetingOptions,
} from "@repo/ui/components/data-table";
import * as React from "react";

import { useShowcaseDatasetFacets } from "@/features/showcase/application/showcase-dataset-source";

import {
  getSectionId,
  SECTION_COLUMN_DEFS,
  SECTION_FIRST_PAGE,
  SECTION_PAGE_SIZES,
  STATUS_FILTER_EDITOR,
  TYPE_FILTER_EDITOR,
  SECTIONS_DATASET,
  useSectionsSource,
} from "./data-table-sample";

/**
 * A search box over every column, a `select` filter that picks one status and a `multi-select` filter that picks any
 * number of section types. Beside each option, the count of rows it would show with the search and the other filter
 * as they are, counted by the API (`facets`). The toolbar shows them in the order of the features, and of the
 * `columns` record.
 */
function featuresWith(facets: FacetingOptions): readonly DataTableFeature[] {
  return [
    globalSearch(),
    filtering({ columns: { status: STATUS_FILTER_EDITOR, type: TYPE_FILTER_EDITOR } }),
    faceting(facets),
    sorting(),
    pagination({ pageSizes: SECTION_PAGE_SIZES }),
  ];
}

/** Search and filters work together: a row shows when it matches the search and every filter. */
export function DataTable2Example(): React.JSX.Element {
  const source = useSectionsSource();
  const facets = useShowcaseDatasetFacets(SECTIONS_DATASET);
  const features = React.useMemo((): readonly DataTableFeature[] => featuresWith({ port: facets }), [facets]);
  return (
    <DataTable
      source={source}
      columns={SECTION_COLUMN_DEFS}
      getRowId={getSectionId}
      aria-label="Proposal sections"
      features={features}
      initialState={SECTION_FIRST_PAGE}
    />
  );
}
