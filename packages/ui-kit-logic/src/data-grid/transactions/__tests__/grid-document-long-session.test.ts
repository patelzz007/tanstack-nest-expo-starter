// Spec §13.5 "No unbounded undo history" and "Memory behaviour must be benchmarked under ... long editing sessions":
// 10,000 transactions on one document keep only the history's limit, undo stops there, and a server document whose
// transactions are confirmed holds none of them once they are.

import { describe, expect, it } from "vite-plus/test";

import { gridApplied } from "../../types/grid-command";
import type { GridTransaction } from "../commands";
import {
  createGridDocument,
  executeGridTransaction,
  settleGridTransaction,
  undoGridDocument,
  type GridDocument,
  type GridDocumentResult,
} from "../grid-document";
import { GRID_DEFAULT_HISTORY_LIMIT } from "../history";
import { gridCellValue } from "../record-model";
import { setCell, sheet, tx } from "./transactions-test-kit";

const SESSION = 10_000;

/** The document a result holds; every step of the session applies. */
function documentOf(result: GridDocumentResult): GridDocument {
  if (!result.ok) throw new Error(`refused: ${result.reason}`);
  return result.document;
}

/** Edit `n` of the session: the quantity of one of ten rows. */
function edit(n: number): GridTransaction {
  return tx(`t${String(n)}`, [setCell(`r${String(n % 10)}`, "qty", n)]);
}

/** The ten rows the session edits. */
const ROWS = Array.from({ length: 10 }, (_, index: number): readonly [string, number] => [`item ${String(index)}`, 0]);

describe("a long editing session (spec §13.5)", () => {
  it("keeps only the last 100 of 10,000 transactions, and undo stops after them", () => {
    let document = createGridDocument(sheet(ROWS), { mode: "local" });
    for (let n = 0; n < SESSION; n += 1) document = documentOf(executeGridTransaction(document, edit(n), {}));

    expect(document.history.past).toHaveLength(GRID_DEFAULT_HISTORY_LIMIT);
    expect(document.history.past.at(0)?.transaction.id).toBe(`t${String(SESSION - GRID_DEFAULT_HISTORY_LIMIT)}`);
    expect(document.history.past.at(-1)?.transaction.id).toBe(`t${String(SESSION - 1)}`);
    expect(document.pending).toEqual([]);

    for (let step = 0; step < GRID_DEFAULT_HISTORY_LIMIT; step += 1) {
      document = documentOf(undoGridDocument(document, {}, `u${String(step)}`));
    }
    expect(undoGridDocument(document, {}, "one-too-many")).toEqual({ ok: false, reason: "nothing-to-undo" });
    expect(document.history.past).toEqual([]);
    expect(document.history.future).toHaveLength(GRID_DEFAULT_HISTORY_LIMIT);
    // Undoing all 100 leaves each row as the edit just before them set it.
    expect(gridCellValue(document.model, "r0", "qty")).toBe(SESSION - GRID_DEFAULT_HISTORY_LIMIT - 10);
  });

  it("holds a configured limit the same way", () => {
    let document = createGridDocument(sheet(ROWS), { mode: "local", historyLimit: 5 });
    for (let n = 0; n < 1000; n += 1) document = documentOf(executeGridTransaction(document, edit(n), {}));

    expect(document.history.past.map((entry) => entry.transaction.id)).toEqual(["t995", "t996", "t997", "t998", "t999"]);
  });

  it("holds no confirmed transaction of a server document, however long the session", () => {
    let document = createGridDocument(sheet(ROWS), { mode: "server" });
    for (let n = 0; n < SESSION; n += 1) {
      document = documentOf(executeGridTransaction(document, edit(n), {}));
      document = settleGridTransaction(document, `t${String(n)}`, gridApplied(`c${String(n)}`), {});
    }

    expect(document.pending).toEqual([]);
    expect(document.issues).toEqual([]);
    expect(document.history.past).toHaveLength(GRID_DEFAULT_HISTORY_LIMIT);
    expect(gridCellValue(document.base, "r9", "qty")).toBe(SESSION - 1);
  });
});
