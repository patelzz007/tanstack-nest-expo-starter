import { describe, expect, it } from "vite-plus/test";

import {
  createGridHistory,
  dropGridHistoryEntry,
  GRID_DEFAULT_HISTORY_LIMIT,
  GRID_MAX_HISTORY_LIMIT,
  parseGridHistory,
  recordGridHistory,
  redoGridHistory,
  revertGridHistoryMove,
  serializeGridHistory,
  undoGridHistory,
  type GridHistory,
  type GridHistoryEntry,
} from "../history";
import { setCell, tx } from "./transactions-test-kit";

/** A history entry of one cell write. */
function entry(id: string): GridHistoryEntry {
  return {
    transaction: tx(id, [setCell("r0", "qty", 1)]),
    inverse: tx(`${id}:inverse`, [setCell("r0", "qty", 0)]),
    reversibility: "reversible",
  };
}

/** The transaction ids of a history's done and undone steps. */
function ids(history: GridHistory): { past: string[]; future: string[] } {
  return { past: history.past.map((item) => item.transaction.id), future: history.future.map((item) => item.transaction.id) };
}

describe("the history", () => {
  it("keeps 100 steps by default, and reads a bad limit as the default", () => {
    expect(createGridHistory().limit).toBe(GRID_DEFAULT_HISTORY_LIMIT);
    expect(createGridHistory(5).limit).toBe(5);
    expect(createGridHistory(0).limit).toBe(GRID_DEFAULT_HISTORY_LIMIT);
    expect(createGridHistory(GRID_MAX_HISTORY_LIMIT + 1).limit).toBe(GRID_DEFAULT_HISTORY_LIMIT);
    expect(createGridHistory(2.5).limit).toBe(GRID_DEFAULT_HISTORY_LIMIT);
  });

  it("drops the oldest step past its limit, and a new step clears redo", () => {
    let history = createGridHistory(2);
    for (const id of ["a", "b", "c"]) {
      history = recordGridHistory(history, entry(id));
    }
    expect(ids(history)).toEqual({ past: ["b", "c"], future: [] });
    const undone = undoGridHistory(history);
    expect(undone === null ? null : ids(undone.history)).toEqual({ past: ["b"], future: ["c"] });
    expect(undone === null ? null : ids(recordGridHistory(undone.history, entry("d")))).toEqual({ past: ["b", "d"], future: [] });
  });

  it("moves steps between undo and redo, and has nothing to take when empty", () => {
    const empty = createGridHistory();
    expect(undoGridHistory(empty)).toBeNull();
    expect(redoGridHistory(empty)).toBeNull();
    const undone = undoGridHistory(recordGridHistory(empty, entry("a")));
    const redone = undone === null ? null : redoGridHistory(undone.history);
    expect(redone?.entry.transaction.id).toBe("a");
    expect(redone === null ? null : ids(redone.history)).toEqual({ past: ["a"], future: [] });
  });

  it("drops a refused step, and takes back an undo or a redo the server refused", () => {
    const history = recordGridHistory(recordGridHistory(createGridHistory(), entry("a")), entry("b"));
    expect(ids(dropGridHistoryEntry(history, "a"))).toEqual({ past: ["b"], future: [] });
    const undone = undoGridHistory(history);
    if (undone === null) {
      throw new Error("expected an undo");
    }
    expect(ids(dropGridHistoryEntry(undone.history, "b"))).toEqual({ past: ["a"], future: [] });
    expect(ids(revertGridHistoryMove(undone.history, "undo", "b"))).toEqual({ past: ["a", "b"], future: [] });
    expect(ids(revertGridHistoryMove(history, "redo", "b"))).toEqual({ past: ["a"], future: ["b"] });
    expect(revertGridHistoryMove(history, "undo", "zz")).toBe(history);
  });
});

describe("serialising the history", () => {
  it("reads back what it wrote", () => {
    const history = undoGridHistory(recordGridHistory(recordGridHistory(createGridHistory(7), entry("a")), entry("b")));
    if (history === null) {
      throw new Error("expected an undo");
    }
    expect(parseGridHistory(serializeGridHistory(history.history))).toEqual(history.history);
  });

  it("refuses text that is not a history, or holds more steps than its limit", () => {
    expect(parseGridHistory("{")).toBeNull();
    expect(parseGridHistory(JSON.stringify({ version: 2, limit: 1, past: [], future: [] }))).toBeNull();
    const two = recordGridHistory(recordGridHistory(createGridHistory(5), entry("a")), entry("b"));
    const tooMany = JSON.stringify({ version: 1, limit: 1, past: two.past, future: [] });
    expect(parseGridHistory(tooMany)).toBeNull();
    const tooManyUndone = JSON.stringify({ version: 1, limit: 1, past: [], future: two.past });
    expect(parseGridHistory(tooManyUndone)).toBeNull();
    const badCommand = JSON.stringify({
      version: 1,
      limit: 5,
      past: [{ ...entry("a"), transaction: { id: "a", origin: "edit", commands: [{ type: "eval" }] } }],
      future: [],
    });
    expect(parseGridHistory(badCommand)).toBeNull();
  });
});
