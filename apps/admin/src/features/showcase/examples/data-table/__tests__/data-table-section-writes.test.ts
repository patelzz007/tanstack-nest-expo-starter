// The writes of the section examples that change their rows: a copy, a removal, and the bulk bar's two actions.
import { DocumentSectionRowSchema } from "@repo/contracts/showcase";
import type { GridBulkActionCommand, GridRowActionCommand } from "@repo/ui-kit-logic";
import { describe, expect, it } from "vite-plus/test";

import {
  markDone,
  sectionActionWrites,
  sectionCopy,
  sectionRemoval,
} from "@/features/showcase/examples/data-table/data-table-section-writes";

import { STORED_SECTIONS } from "./data-table-examples-api";

/** The first section, the cover page. */
const COVER = DocumentSectionRowSchema.parse(STORED_SECTIONS.at(0));

describe("the section examples' writes", () => {
  it("copy a section with (copy) after its title, right after it, or remove it, and refuse one already gone", () => {
    const duplicate: GridRowActionCommand = { type: "row.action", commandId: "c", actionId: "duplicate", rowId: "s-1" };

    expect(sectionActionWrites("sections", COVER, duplicate)).toEqual({
      ok: true,
      changes: [
        { kind: "copy", datasetId: "sections", rowId: "s-1", changes: { header: "Cover page (copy)" }, afterRowId: "s-1" },
      ],
    });
    expect(sectionActionWrites("sections", COVER, { ...duplicate, actionId: "delete" })).toEqual({
      ok: true,
      changes: [sectionRemoval("sections", "s-1")],
    });
    expect(sectionActionWrites("sections", undefined, duplicate)).toEqual({ ok: false, reason: "The section was deleted" });
    expect(sectionCopy("sections", COVER)).toMatchObject({ kind: "copy", rowId: "s-1" });
  });

  it("mark sections done as one change of the rows the API matches, and leave Delete to row-by-row removals", () => {
    const done: GridBulkActionCommand = {
      type: "row.bulk-action",
      commandId: "b",
      actionId: "mark-done",
      target: { kind: "rows", rowIds: ["s-1"] },
    };

    expect(markDone(done)).toEqual({ where: null, changes: { status: "Done" } });
    expect(markDone({ ...done, actionId: "delete" })).toBeNull();
  });
});
