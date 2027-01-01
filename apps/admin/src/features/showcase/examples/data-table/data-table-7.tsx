import { DataTable, rowReorder, type GridRowMoveCommand } from "@repo/ui/components/data-table";
import * as React from "react";

import { DOCUMENT_SECTIONS, getSectionId, SECTION_COLUMN_DEFS, type DocumentSection } from "./data-table-sample";

const SHOWN_SECTION_COUNT = 6;
const SECTIONS: readonly DocumentSection[] = DOCUMENT_SECTIONS.slice(0, SHOWN_SECTION_COUNT);

/**
 * The rows in a new order, named by id. A row the table was not showing (hidden by a filter) keeps its place after the
 * ones that were.
 */
export function reorderSections(sections: readonly DocumentSection[], orderedIds: readonly string[]): readonly DocumentSection[] {
  const byId = new Map(sections.map((section) => [section.id, section]));
  const shown = orderedIds.flatMap((id) => {
    const section = byId.get(id);
    return section === undefined ? [] : [section];
  });
  const shownIds = new Set(orderedIds);
  return [...shown, ...sections.filter((section) => !shownIds.has(section.id))];
}

/**
 * The rows after a move command: the row `rowId` put just before `beforeRowId`, or at the end when that is `null`. The
 * command names rows by id, so it means the same whatever is on screen.
 */
export function moveSection(sections: readonly DocumentSection[], move: GridRowMoveCommand): readonly DocumentSection[] {
  const others = sections.map(getSectionId).filter((id): boolean => id !== move.rowId);
  const before = move.beforeRowId === null ? -1 : others.indexOf(move.beforeRowId);
  const at = before < 0 ? others.length : before;
  return reorderSections(sections, [...others.slice(0, at), move.rowId, ...others.slice(at)]);
}

/**
 * Drag a row by its grip, or use its Move up and Move down buttons, or focus the grip and use Space and the arrow keys.
 * Each move is a command; the example writes the new order into its own rows, and the table shows the order the rows
 * have.
 */
export function DataTable7Example(): React.JSX.Element {
  const [sections, setSections] = React.useState<readonly DocumentSection[]>(SECTIONS);

  const features = React.useMemo(
    () => [
      rowReorder({
        onMove: (move: GridRowMoveCommand): void => {
          setSections((current) => moveSection(current, move));
        },
        rowLabel: (row): string => row.getValue<string>("header"),
      }),
    ],
    [],
  );

  return (
    <DataTable
      data={sections}
      columns={SECTION_COLUMN_DEFS}
      getRowId={getSectionId}
      aria-label="Proposal sections in order"
      features={features}
    />
  );
}
