// The writes of the proposal-section examples that change their rows (3, 4 and 29; #51: the API holds the rows, and
// every change is a command it carries out). Each example names its own variant of the sections, so its writes never
// reach another example's rows. A row action reads its row from the API first; a bulk action's "Mark done" is one
// change of the rows the API matches, and its "Delete" removes each row reached.

import type { GridBulkActionCommand, GridCommandPort, GridRowActionCommand } from "@repo/ui-kit-logic";
import type { GridQueryPort } from "@repo/ui/components/data-table";

import type { ShowcaseRowWrite } from "@/features/showcase/application/showcase-dataset-source";

import { type PlannedChanges, type RowChangesCommand, servedBulkPort, type UniformChange } from "./data-table-extra-shared";
import { getSectionId, type DocumentSection } from "./data-table-sample";

/** A copy of a section with "(copy)" after its title: the API puts it right after the original, under the next id. */
export function sectionCopy(datasetId: string, section: DocumentSection): ShowcaseRowWrite {
  return {
    kind: "copy",
    datasetId,
    rowId: section.id,
    changes: { header: `${section.header} (copy)` },
    afterRowId: section.id,
  };
}

/** The removal of a section, whatever its version. */
export function sectionRemoval(datasetId: string, rowId: string): ShowcaseRowWrite {
  return { kind: "remove", datasetId, rowId, version: null };
}

/**
 * What a row menu's Duplicate or Delete writes to a section as the API holds it now: a copy, or its removal. A
 * section already gone is refused.
 */
export function sectionActionWrites(
  datasetId: string,
  section: DocumentSection | undefined,
  command: GridRowActionCommand,
): PlannedChanges {
  if (section === undefined) return { ok: false, reason: "The section was deleted" };
  const write = command.actionId === "duplicate" ? sectionCopy(datasetId, section) : sectionRemoval(datasetId, section.id);
  return { ok: true, changes: [write] };
}

/** "Mark done" is the same change of every section it reaches; "Delete" is not. */
export function markDone(command: GridBulkActionCommand): UniformChange | null {
  return command.actionId === "mark-done" ? { where: null, changes: { status: "Done" } } : null;
}

/**
 * The bulk bar's port over a sections dataset: "Mark done" is one change of the rows the API matches (the ticked ones,
 * or every matching one but those unticked); "Delete" removes each row reached, as the API holds them now.
 */
export function sectionBulkPort(
  datasetId: string,
  source: GridQueryPort<DocumentSection>,
  changes: GridCommandPort<RowChangesCommand>,
): GridCommandPort<GridBulkActionCommand> {
  return servedBulkPort({
    datasetId,
    source,
    changes,
    idOf: getSectionId,
    uniform: markDone,
    plan: (sections: readonly DocumentSection[]): PlannedChanges => ({
      ok: true,
      changes: sections.map((section: DocumentSection): ShowcaseRowWrite => sectionRemoval(datasetId, section.id)),
    }),
  });
}
