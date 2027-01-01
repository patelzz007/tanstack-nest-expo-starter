import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import { GRID_DEFAULT_HISTORY_LIMIT } from "../../transactions/history";
import {
  createGridCellEditHistory,
  dropGridCellChange,
  recordGridCellChange,
  redoGridCellChange,
  revertGridCellHistoryMove,
  undoGridCellChange,
  type GridCellChange,
} from "../edit-history";

const cell = { rowId: "r1", columnId: "title" };

/** A change numbered `n`, from `n - 1` to `n`. */
function change(n: number): GridCellChange {
  return { id: `c${String(n)}`, cell, before: n - 1, after: n };
}

describe("the cell edit history", () => {
  it("keeps 100 steps by default, and reads a bad limit as the default", () => {
    expect(createGridCellEditHistory().limit).toBe(GRID_DEFAULT_HISTORY_LIMIT);
    expect(createGridCellEditHistory(0).limit).toBe(GRID_DEFAULT_HISTORY_LIMIT);
    expect(createGridCellEditHistory(2.5).limit).toBe(GRID_DEFAULT_HISTORY_LIMIT);
    expect(createGridCellEditHistory(5).limit).toBe(5);
  });

  it("undoes the last step and redoes it, and a new step clears what was undone", () => {
    const history = recordGridCellChange(recordGridCellChange(createGridCellEditHistory(), change(1)), change(2));
    const undone = undoGridCellChange(history);
    expect(undone?.change).toEqual(change(2));
    const redone = undone === null ? null : redoGridCellChange(undone.history);
    expect(redone?.change).toEqual(change(2));
    expect(redone?.history.past).toEqual([change(1), change(2)]);
    const fresh = undone === null ? history : recordGridCellChange(undone.history, change(3));
    expect(fresh.future).toEqual([]);
  });

  it("has nothing to undo or redo when empty", () => {
    expect(undoGridCellChange(createGridCellEditHistory())).toBeNull();
    expect(redoGridCellChange(createGridCellEditHistory())).toBeNull();
  });

  it("never holds more steps than its limit, dropping the oldest", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 20 }), fc.integer({ min: 0, max: 60 }), (limit: number, count: number) => {
        let history = createGridCellEditHistory(limit);
        for (let n = 1; n <= count; n += 1) history = recordGridCellChange(history, change(n));
        expect(history.past.length).toBe(Math.min(limit, count));
        if (count > 0) expect(history.past.at(-1)).toEqual(change(count));
      }),
    );
  });

  it("drops a step the server refused", () => {
    const history = recordGridCellChange(recordGridCellChange(createGridCellEditHistory(), change(1)), change(2));
    expect(dropGridCellChange(history, "c1").past).toEqual([change(2)]);
    const undone = undoGridCellChange(history);
    expect(undone === null ? [] : dropGridCellChange(undone.history, "c2").future).toEqual([]);
  });

  it("moves an undo or redo the server refused back where it was", () => {
    const history = recordGridCellChange(createGridCellEditHistory(), change(1));
    const undone = undoGridCellChange(history);
    const afterUndo = undone === null ? history : revertGridCellHistoryMove(undone.history, "undo", "c1");
    expect(afterUndo).toEqual(history);
    const redone = undone === null ? null : redoGridCellChange(undone.history);
    const afterRedo = redone === null ? history : revertGridCellHistoryMove(redone.history, "redo", "c1");
    expect(afterRedo.future).toEqual([change(1)]);
    expect(afterRedo.past).toEqual([]);
    expect(revertGridCellHistoryMove(history, "undo", "missing")).toBe(history);
  });
});
