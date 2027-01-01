import { describe, expect, it } from "vite-plus/test";

import { gridErr, gridOk } from "../../types/grid-result";
import {
  cancelGridCellEdit,
  commitGridCellEdit,
  draftGridCellEdit,
  gridEditCheckOf,
  type GridCellEditCheck,
  gridTextDraft,
  gridValueDraft,
  idleGridCellEdit,
  isEditingGridCell,
  startGridCellEdit,
} from "../cell-edit";
import type { GridEditDraft } from "../cell-edit";
import { parseGridNumberInput, GRID_PLAIN_SEPARATORS } from "../edit-input";
import type { GridEditValue } from "../edit-value";

const cell = { rowId: "r1", columnId: "qty" };

/** Reads a text draft as a number, and a value draft as it is. */
function read(draft: GridEditDraft) {
  return draft.kind === "text" ? parseGridNumberInput(draft.text, GRID_PLAIN_SEPARATORS) : gridOk(draft.value);
}

/** Quantities must be positive. */
const check: GridCellEditCheck = gridEditCheckOf(read, (value: GridEditValue) =>
  value === null || Number(value) > 0 ? null : { code: "too-small", minimum: 0, inclusive: false },
);

describe("a cell edit", () => {
  it("opens on a cell with its value and a draft", () => {
    const session = startGridCellEdit(cell, 3, gridTextDraft("3"));
    expect(session).toEqual({ status: "editing", cell, initial: 3, draft: { kind: "text", text: "3" } });
    expect(isEditingGridCell(session, cell)).toBe(true);
    expect(isEditingGridCell(session, { rowId: "r2", columnId: "qty" })).toBe(false);
    expect(isEditingGridCell(idleGridCellEdit(), cell)).toBe(false);
  });

  it("commits a changed value as a write and closes", () => {
    const session = draftGridCellEdit(startGridCellEdit(cell, 3, gridTextDraft("3")), gridTextDraft("7"));
    expect(commitGridCellEdit(session, check)).toEqual({
      session: { status: "idle" },
      effect: { kind: "write", cell, previous: 3, value: 7 },
    });
  });

  it("closes with nothing to write when the value did not change", () => {
    const session = startGridCellEdit(cell, 3, gridTextDraft("3.0"));
    expect(commitGridCellEdit(session, check)).toEqual({ session: { status: "idle" }, effect: { kind: "unchanged", cell } });
  });

  it("keeps a refused draft open with its problem, and checks it again as it changes", () => {
    const refused = commitGridCellEdit(startGridCellEdit(cell, 3, gridTextDraft("-1")), check);
    expect(refused.effect).toEqual({ kind: "none" });
    expect(refused.session).toMatchObject({ status: "invalid", problem: { code: "too-small" } });
    const stillWrong = draftGridCellEdit(refused.session, gridTextDraft("x"), check);
    expect(stillWrong).toMatchObject({ status: "invalid", problem: { code: "not-a-number" } });
    const fixed = draftGridCellEdit(stillWrong, gridTextDraft("5"), check);
    expect(fixed).toMatchObject({ status: "editing", draft: { text: "5" } });
    expect(draftGridCellEdit(refused.session, gridTextDraft("x"))).toMatchObject({ status: "editing" });
  });

  it("never shows a problem before the first commit", () => {
    expect(draftGridCellEdit(startGridCellEdit(cell, 3, gridTextDraft("3")), gridTextDraft("x"), check)).toMatchObject({
      status: "editing",
    });
  });

  it("takes picked values as drafts", () => {
    const session = startGridCellEdit(cell, 3, gridValueDraft(3));
    expect(commitGridCellEdit(draftGridCellEdit(session, gridValueDraft(4)), check).effect).toEqual({
      kind: "write",
      cell,
      previous: 3,
      value: 4,
    });
  });

  it("cancels on purpose, and does nothing when nothing is open", () => {
    expect(cancelGridCellEdit(startGridCellEdit(cell, 3, gridTextDraft("9")))).toEqual({ status: "idle" });
    const idle = idleGridCellEdit();
    expect(cancelGridCellEdit(idle)).toBe(idle);
    expect(draftGridCellEdit(idle, gridTextDraft("x"))).toBe(idle);
    expect(commitGridCellEdit(idle, check)).toEqual({ session: idle, effect: { kind: "none" } });
  });

  it("reports a reading problem before the column's rule", () => {
    const failing = gridEditCheckOf(
      () => gridErr({ code: "not-a-number" }),
      () => ({ code: "invalid" }),
    );
    expect(failing(gridTextDraft("?"))).toEqual({ ok: false, error: { code: "not-a-number" } });
  });
});
