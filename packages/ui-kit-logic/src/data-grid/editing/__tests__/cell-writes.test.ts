import { describe, expect, it } from "vite-plus/test";

import { gridApplied, gridConflict, type GridCommandResult, gridRejected } from "../../types/grid-command";
import {
  beginGridCellWrite,
  dismissGridCellFailure,
  gridCellFailure,
  gridCellShownValue,
  isGridCellWritePending,
  isGridRowWritePending,
  noGridCellWrites,
  pruneGridCellWrites,
  settleGridCellWrite,
} from "../cell-writes";

const cell = { rowId: "r1", columnId: "title" };
const other = { rowId: "r2", columnId: "title" };

/** The state with one pending write of "New" over "Old". */
function pending(commandId = "c1") {
  return beginGridCellWrite(noGridCellWrites(), { commandId, cell, previous: "Old", value: "New", origin: "edit" });
}

describe("optimistic cell writes", () => {
  it("show a pending write at once, busy on its cell and its row", () => {
    const state = pending();
    expect(gridCellShownValue(state, cell, "Old")).toBe("New");
    expect(gridCellShownValue(state, other, "Other")).toBe("Other");
    expect(isGridCellWritePending(state, cell)).toBe(true);
    expect(isGridRowWritePending(state, "r1")).toBe(true);
    expect(isGridRowWritePending(state, "r2")).toBe(false);
  });

  it("keep an applied write until the rows are read again", () => {
    const { state, outcome } = settleGridCellWrite(pending(), "c1", gridApplied("c1"));
    expect(outcome).toMatchObject({ kind: "applied", write: { value: "New" } });
    expect(isGridCellWritePending(state, cell)).toBe(false);
    expect(gridCellShownValue(state, cell, "Old")).toBe("New");
    // The rows were read again: whatever they hold now is what shows.
    expect(gridCellShownValue(state, cell, "New")).toBe("New");
    expect(gridCellShownValue(state, cell, "Someone else's")).toBe("Someone else's");
  });

  it("roll back a rejected write and keep its reason", () => {
    const { state, outcome } = settleGridCellWrite(pending(), "c1", gridRejected("c1", "Title is locked"));
    expect(outcome).toMatchObject({ kind: "failed", failure: { kind: "rejected", reason: "Title is locked" } });
    expect(gridCellShownValue(state, cell, "Old")).toBe("Old");
    expect(gridCellFailure(state, cell)).toEqual({ kind: "rejected", reason: "Title is locked" });
  });

  it("keep the server's code for why a write was refused, for the cell to say it in its own words", () => {
    const refused: GridCommandResult = { ...gridRejected("c1", "This row does not exist"), because: { code: "row-gone" } };
    const { state } = settleGridCellWrite(pending(), "c1", refused);
    expect(gridCellFailure(state, cell)).toEqual({
      kind: "rejected",
      reason: "This row does not exist",
      because: { code: "row-gone" },
    });
  });

  it("roll back a write that could not be sent", () => {
    const { state } = settleGridCellWrite(pending(), "c1", null);
    expect(gridCellFailure(state, cell)).toEqual({ kind: "unavailable" });
    expect(gridCellShownValue(state, cell, "Old")).toBe("Old");
  });

  it("show the server's value after a conflict, when the port gives it", () => {
    const issue = { rowId: "r1", columnId: "title", message: "Changed by Aina" };
    const withValue = settleGridCellWrite(pending(), "c1", gridConflict("c1", [issue], [{ ...cell, server: "Theirs" }]));
    expect(gridCellShownValue(withValue.state, cell, "Old")).toBe("Theirs");
    expect(gridCellFailure(withValue.state, cell)).toEqual({ kind: "conflict", reason: "Changed by Aina" });
    const without = settleGridCellWrite(pending(), "c1", gridConflict("c1", [], [{ ...other, server: "x" }]));
    expect(gridCellShownValue(without.state, cell, "Old")).toBe("Old");
    expect(gridCellFailure(without.state, cell)).toEqual({ kind: "conflict", reason: "" });
  });

  it("ignore an answer for a write a newer one replaced", () => {
    const newer = beginGridCellWrite(pending("c1"), { commandId: "c2", cell, previous: "New", value: "Newer", origin: "edit" });
    const settled = settleGridCellWrite(newer, "c1", gridRejected("c1", "late"));
    expect(settled.outcome).toBeNull();
    expect(settled.state).toBe(newer);
  });

  it("clear a cell's failure when it is written again, or dismissed", () => {
    const failed = settleGridCellWrite(pending(), "c1", gridRejected("c1", "no")).state;
    const again = beginGridCellWrite(failed, { commandId: "c3", cell, previous: "Old", value: "Again", origin: "edit" });
    expect(gridCellFailure(again, cell)).toBeNull();
    expect(gridCellFailure(dismissGridCellFailure(failed, cell), cell)).toBeNull();
    const clean = noGridCellWrites();
    expect(dismissGridCellFailure(clean, cell)).toBe(clean);
  });

  it("let go of applied writes the rows caught up with, and of rows that went", () => {
    const applied = settleGridCellWrite(pending(), "c1", gridApplied("c1")).state;
    expect(pruneGridCellWrites(applied, () => "Old")).toBe(applied);
    expect(pruneGridCellWrites(applied, () => "New").writes.size).toBe(0);
    expect(pruneGridCellWrites(applied, () => undefined).writes.size).toBe(0);
    const stillPending = pending();
    expect(pruneGridCellWrites(stillPending, () => undefined)).toBe(stillPending);
  });
});
