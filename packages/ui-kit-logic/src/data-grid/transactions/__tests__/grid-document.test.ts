import { describe, expect, it } from "vite-plus/test";

import type { GridTransaction } from "../commands";
import {
  acceptGridServerValues,
  commitGridTransaction,
  createGridDocument,
  createGridSaveIndex,
  dismissGridIssue,
  executeGridTransaction,
  redoGridDocument,
  retryGridIssue,
  settleGridTransaction,
  undoGridDocument,
  type GridDocument,
  type GridDocumentResult,
} from "../grid-document";
import { recordGridHistory } from "../history";
import { areGridModelsEqual, gridCellValue } from "../record-model";
import { setCell, sheet, tx } from "./transactions-test-kit";

const start = sheet([
  ["Apple", 3],
  ["Bean", 5],
]);

/** The document of a result the test knows changed it. */
function changed(result: GridDocumentResult | null): GridDocument {
  if (result === null || !result.ok) {
    throw new Error(`refused: ${result === null ? "no issue" : result.reason}`);
  }
  return result.document;
}

/** The quantity of row r0 as people see it. */
function qty(document: GridDocument, rowId = "r0"): number | string | boolean | null {
  return gridCellValue(document.model, rowId, "qty");
}

describe("a local document", () => {
  it("applies, undoes and redoes at once, with nothing to send", () => {
    const local = createGridDocument(start, { mode: "local" });
    const edited = executeGridTransaction(local, tx("t1", [setCell("r0", "qty", 4)]), {});
    expect(edited.ok ? edited.commit : "refused").toBeNull();
    const document = changed(edited);
    expect(qty(document)).toBe(4);
    expect(document.base).toBe(document.model);
    const undone = changed(undoGridDocument(document, {}, "u1"));
    expect(qty(undone)).toBe(3);
    const redone = changed(redoGridDocument(undone, {}, "r1"));
    expect(qty(redone)).toBe(4);
    expect(redone.history.past.at(-1)?.transaction.id).toBe("t1");
  });

  it("refuses a transaction that does not apply, and undo or redo with nothing to take", () => {
    const local = createGridDocument(start, { mode: "local", historyLimit: 3 });
    expect(local.history.limit).toBe(3);
    expect(executeGridTransaction(local, tx("t", [setCell("zz", "qty", 1)]), {})).toEqual({
      ok: false,
      reason: "refused",
      error: { code: "unknown-row", rowId: "zz" },
      commandIndex: 0,
    });
    expect(undoGridDocument(local, {}, "u")).toEqual({ ok: false, reason: "nothing-to-undo" });
    expect(redoGridDocument(local, {}, "r")).toEqual({ ok: false, reason: "nothing-to-redo" });
  });

  it("undoes an irreversible step locally, since no server is involved", () => {
    const local = createGridDocument(start, { mode: "local" });
    const document = changed(executeGridTransaction(local, { ...tx("t", [setCell("r0", "qty", 9)]), irreversible: true }, {}));
    expect(qty(changed(undoGridDocument(document, {}, "u")))).toBe(3);
  });

  it("refuses an undo or a redo whose step no longer applies (a history from somewhere else)", () => {
    const stale = tx("s", [setCell("gone", "qty", 1)]);
    const local = createGridDocument(start, { mode: "local" });
    const withStale: GridDocument = {
      ...local,
      history: recordGridHistory(local.history, { transaction: stale, inverse: stale, reversibility: "reversible" }),
    };
    expect(undoGridDocument(withStale, {}, "u")).toMatchObject({ ok: false, reason: "refused" });
    const undoneStale: GridDocument = {
      ...local,
      history: { ...local.history, future: [{ transaction: stale, inverse: stale, reversibility: "reversible" }] },
    };
    expect(redoGridDocument(undoneStale, {}, "r")).toMatchObject({ ok: false, reason: "refused" });
  });
});

describe("a server document", () => {
  const server = createGridDocument(start, { mode: "server" });

  it("shows a change at once, sends it, and settles it into the base when applied", () => {
    const edited = executeGridTransaction(server, tx("t1", [setCell("r0", "qty", 4)]), {});
    expect(edited.ok ? edited.commit?.id : null).toBe("t1");
    const document = changed(edited);
    expect(qty(document)).toBe(4);
    expect(gridCellValue(document.base, "r0", "qty")).toBe(3);
    expect(createGridSaveIndex(document).cell("r0", "qty")).toBe("saving");
    const settled = settleGridTransaction(document, "t1", { status: "applied" }, {});
    expect(settled.pending).toEqual([]);
    expect(gridCellValue(settled.base, "r0", "qty")).toBe(4);
    expect(createGridSaveIndex(settled).cell("r0", "qty")).toBeNull();
    expect(settleGridTransaction(settled, "t1", { status: "applied" }, {})).toBe(settled);
  });

  it("folds confirmations into the base in order, even when the server answers out of order", () => {
    const one = changed(executeGridTransaction(server, tx("t1", [setCell("r0", "qty", 4)]), {}));
    const two = changed(executeGridTransaction(one, tx("t2", [setCell("r0", "qty", 6)]), {}));
    const second = settleGridTransaction(two, "t2", { status: "applied" }, {});
    expect(gridCellValue(second.base, "r0", "qty")).toBe(3);
    expect(second.pending.map((item) => item.status)).toEqual(["pending", "applied"]);
    const both = settleGridTransaction(second, "t1", { status: "applied" }, {});
    expect(gridCellValue(both.base, "r0", "qty")).toBe(6);
    expect(both.pending).toEqual([]);
  });

  it("rolls a rejected change back and keeps the person's input as an issue", () => {
    const document = changed(executeGridTransaction(server, tx("t1", [setCell("r0", "qty", -1)]), {}));
    const rejected = settleGridTransaction(
      document,
      "t1",
      { status: "rejected", reason: "Quantity must be positive", cells: [{ rowId: "r0", columnId: "qty", message: "Too low" }] },
      {},
    );
    expect(qty(rejected)).toBe(3);
    expect(rejected.history.past).toEqual([]);
    expect(rejected.issues).toEqual([
      {
        kind: "rejected",
        transaction: document.pending.at(0)?.transaction,
        changes: [{ kind: "cell", rowId: "r0", columnId: "qty", previous: 3, value: -1 }],
        reason: "Quantity must be positive",
        cells: [{ rowId: "r0", columnId: "qty", message: "Too low" }],
      },
    ]);
    expect(createGridSaveIndex(rejected).cell("r0", "qty")).toBe("failed");
    expect(createGridSaveIndex(rejected).row("r0")).toBe("failed");
    expect(createGridSaveIndex(rejected).row("r1")).toBeNull();
  });

  it("rolls back the changes that built on a rejected one, as issues too", () => {
    const inserted = changed(
      executeGridTransaction(
        server,
        tx("t1", [{ type: "insert-rows", rows: [{ rowId: "n", index: 2, values: [] }] }], "rows"),
        {},
      ),
    );
    const typed = changed(executeGridTransaction(inserted, tx("t2", [setCell("n", "qty", 1)]), {}));
    expect(createGridSaveIndex(inserted).row("n")).toBe("saving");
    const rejected = settleGridTransaction(typed, "t1", { status: "rejected", reason: "No" }, {});
    expect(rejected.model.rowIds).toEqual(["r0", "r1"]);
    expect(rejected.pending).toEqual([]);
    expect(rejected.issues.map((issue) => (issue.kind === "rejected" ? issue.reason : issue.kind))).toEqual([
      "No",
      "depends-on-refused",
    ]);
    expect(rejected.history.past).toEqual([]);
  });

  it("reads a port that throws as unreachable, so nothing is lost", async () => {
    const port = {
      commit: async (transaction: GridTransaction): Promise<{ readonly status: "applied" }> => {
        if (transaction.id === "down") {
          throw new Error("offline");
        }
        return { status: "applied" };
      },
    };
    expect(await commitGridTransaction(port, tx("down", [setCell("r0", "qty", 1)]))).toEqual({
      status: "rejected",
      reason: "unreachable",
    });
    expect(await commitGridTransaction(port, tx("up", [setCell("r0", "qty", 1)]), new AbortController().signal)).toEqual({
      status: "applied",
    });
  });

  it("reports a conflict and lets the consumer keep theirs or keep the server's", () => {
    const document = changed(executeGridTransaction(server, tx("t1", [setCell("r0", "qty", 4)]), {}));
    const conflicted = settleGridTransaction(
      document,
      "t1",
      {
        status: "conflict",
        conflicts: [
          { rowId: "r0", columnId: "qty", local: 4, server: 7 },
          { rowId: "gone", columnId: "qty", local: 1, server: 2 },
        ],
      },
      {},
    );
    expect(qty(conflicted)).toBe(3);
    expect(createGridSaveIndex(conflicted).cell("r0", "qty")).toBe("conflict");

    const theirs = acceptGridServerValues(conflicted, "t1", {});
    expect(theirs === null ? null : qty(theirs)).toBe(7);
    expect(theirs?.issues).toEqual([]);
    expect(theirs?.history.past).toEqual([]);

    const mine = retryGridIssue(conflicted, "t1", {}, "t1-again");
    expect(mine?.ok ? mine.commit : null).toMatchObject({ id: "t1-again", supersedes: "t1" });
    expect(mine?.ok ? qty(mine.document) : null).toBe(4);
    expect(mine?.ok ? mine.document.issues : null).toEqual([]);
  });

  it("retries or dismisses a rejection, and ignores an unknown issue", () => {
    const document = changed(executeGridTransaction(server, tx("t1", [setCell("r0", "qty", 4)]), {}));
    const rejected = settleGridTransaction(document, "t1", { status: "rejected", reason: "No" }, {});
    expect(acceptGridServerValues(rejected, "t1", {})).toBeNull();
    expect(acceptGridServerValues(rejected, "zz", {})).toBeNull();
    expect(retryGridIssue(rejected, "zz", {}, "x")).toBeNull();
    expect(dismissGridIssue(rejected, "t1").issues).toEqual([]);
    expect(dismissGridIssue(rejected, "zz")).toBe(rejected);
  });

  it("undoes a confirmed change by sending a compensating transaction, and redoes it as a new one", () => {
    const confirmed = settleGridTransaction(
      changed(executeGridTransaction(server, tx("t1", [setCell("r0", "qty", 4)]), {})),
      "t1",
      { status: "applied" },
      {},
    );
    const undo = undoGridDocument(confirmed, {}, "u1");
    expect(undo.ok ? undo.commit : null).toMatchObject({ id: "u1", origin: "undo", compensates: "t1" });
    const undone = changed(undo);
    expect(qty(undone)).toBe(3);
    expect(gridCellValue(undone.base, "r0", "qty")).toBe(4);
    expect(undoGridDocument(undone, {}, "u2")).toEqual({ ok: false, reason: "pending" });
    expect(redoGridDocument(undone, {}, "r1")).toEqual({ ok: false, reason: "pending" });

    const compensated = settleGridTransaction(undone, "u1", { status: "applied" }, {});
    expect(gridCellValue(compensated.base, "r0", "qty")).toBe(3);
    const redo = redoGridDocument(compensated, {}, "r1");
    expect(redo.ok ? redo.commit : null).toMatchObject({ id: "r1", origin: "redo", compensates: "t1" });
    const redone = settleGridTransaction(changed(redo), "r1", { status: "applied" }, {});
    expect(qty(redone)).toBe(4);
    expect(redone.history.past.at(-1)?.transaction.id).toBe("r1");
  });

  it("puts the step back when the server refuses an undo or a redo", () => {
    const confirmed = settleGridTransaction(
      changed(executeGridTransaction(server, tx("t1", [setCell("r0", "qty", 4)]), {})),
      "t1",
      { status: "applied" },
      {},
    );
    const undoRefused = settleGridTransaction(
      changed(undoGridDocument(confirmed, {}, "u1")),
      "u1",
      { status: "rejected", reason: "No" },
      {},
    );
    expect(qty(undoRefused)).toBe(4);
    expect(undoRefused.history.past.map((entry) => entry.transaction.id)).toEqual(["t1"]);
    expect(undoRefused.history.future).toEqual([]);

    const undone = settleGridTransaction(changed(undoGridDocument(confirmed, {}, "u1")), "u1", { status: "applied" }, {});
    const redoRefused = settleGridTransaction(
      changed(redoGridDocument(undone, {}, "r1")),
      "r1",
      { status: "rejected", reason: "No" },
      {},
    );
    expect(qty(redoRefused)).toBe(3);
    expect(redoRefused.history.past).toEqual([]);
    expect(redoRefused.history.future.map((entry) => entry.transaction.id)).toEqual(["r1"]);
  });

  it("refuses to undo an irreversible change the server accepted", () => {
    const bulk = tx(
      "b1",
      [
        {
          type: "apply-bulk-action",
          action: "archive",
          target: { kind: "all-matching", queryKey: "q", excludedRowIds: [], count: 900 },
          confirmation: { queryKey: "q", count: 900 },
          values: [{ columnId: "due", value: 1 }],
        },
      ],
      "bulk-action",
    );
    const confirmed = settleGridTransaction(changed(executeGridTransaction(server, bulk, {})), "b1", { status: "applied" }, {});
    expect(undoGridDocument(confirmed, {}, "u")).toEqual({ ok: false, reason: "irreversible" });
    expect(areGridModelsEqual(confirmed.model, confirmed.base)).toBe(true);
  });
});
