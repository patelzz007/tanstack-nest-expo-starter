import { MobileSectionRowSchema } from "@repo/contracts/showcase/mobile";
import { DataTable } from "@repo/ui-native/components/data-table";
import * as React from "react";

import { useShowcaseTable } from "../showcase-table-source";
import { SECTION_COLUMNS, sectionId } from "./data-table-sample";

/** A page this long would be slow to draw whole; the table draws only the rows in view. */
const PAGE_SIZE = 1_000;
/** The scrolling body's height, in points. */
const MAX_HEIGHT = 420;

// Two thousand numbered sections in the API (`mobile-many-sections`): a thousand a page, searched on the server.
export function DataTable12Example(): React.JSX.Element {
  const { source } = useShowcaseTable("mobile-many-sections", MobileSectionRowSchema);
  return (
    <DataTable
      source={source}
      getRowId={sectionId}
      columns={SECTION_COLUMNS}
      searchable
      virtualizeRows
      maxHeight={MAX_HEIGHT}
      pageSize={PAGE_SIZE}
      title="Virtualised rows"
      description="A thousand rows a page in one scrolling body: only the rows in view are drawn."
    />
  );
}
