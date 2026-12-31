// Benchmarks of transactions and history (answer 46, spec §5.11): 100 transactions on a 10,000-row document, then
// undoing and redoing all of them, and the history's bookkeeping at its default limit of 100. Results in
// packages/ui/docs/data-grid/PERFORMANCE.md.

import { describe } from "vite-plus/test";

import { benchmark } from "../../../../test/data-grid/bench-fixtures";
import type { GridTransaction } from "../commands";
import {
  createGridDocument,
  executeGridTransaction,
  redoGridDocument,
  undoGridDocument,
  type GridDocument,
  type GridDocumentResult,
} from "../grid-document";
import { createGridHistory, recordGridHistory, type GridHistory } from "../history";
import { createGridRecordModel, type GridRecordModel } from "../record-model";

const ROWS = 10_000;
const TRANSACTIONS = 100;
const COLUMNS = ["name", "qty", "price", "note"];

/** A model of `ROWS` rows and four columns. */
function model(): GridRecordModel {
  return createGridRecordModel(
    COLUMNS,
    Array.from({ length: ROWS }, (_, index: number) => ({
      rowId: `r${String(index)}`,
      values: [
        { columnId: "name", value: `Item ${String(index)}` },
        { columnId: "qty", value: index % 50 },
        { columnId: "price", value: (index % 997) / 10 },
        { columnId: "note", value: null },
      ],
    })),
  );
}

/** Transaction `n`: an edit of ten cells in rows spread across the document. */
function transaction(n: number): GridTransaction {
  return {
    id: `t${String(n)}`,
    origin: "edit",
    commands: [
      {
        type: "set-cells",
        cells: Array.from({ length: 10 }, (_, cell: number) => ({
          rowId: `r${String((n * 97 + cell * 1009) % ROWS)}`,
          columnId: "qty",
          value: n + cell,
        })),
      },
    ],
  };
}

/** The document a result holds; the benchmark's steps always apply. */
function documentOf(result: GridDocumentResult): GridDocument {
  if (!result.ok) throw new Error(`refused: ${result.reason}`);
  return result.document;
}

const transactions = Array.from({ length: TRANSACTIONS }, (_, n: number): GridTransaction => transaction(n));

/** Applies every transaction, in order. */
function applyAll(start: GridDocument): GridDocument {
  return transactions.reduce(
    (document: GridDocument, next: GridTransaction): GridDocument => documentOf(executeGridTransaction(document, next, {})),
    start,
  );
}

describe(`transactions, ${String(ROWS)} rows`, () => {
  const fresh = createGridDocument(model(), { mode: "local" });
  const done = applyAll(fresh);
  const undone = transactions
    .toReversed()
    .reduce(
      (document: GridDocument, next: GridTransaction): GridDocument => documentOf(undoGridDocument(document, {}, next.id)),
      done,
    );

  benchmark("apply 100 transactions of 10 cells each", () => void applyAll(fresh), ROWS);
  benchmark(
    "undo all 100",
    () => {
      transactions
        .toReversed()
        .reduce(
          (document: GridDocument, next: GridTransaction): GridDocument => documentOf(undoGridDocument(document, {}, next.id)),
          done,
        );
    },
    ROWS,
  );
  benchmark(
    "redo all 100",
    () => {
      transactions.reduce(
        (document: GridDocument, next: GridTransaction): GridDocument => documentOf(redoGridDocument(document, {}, next.id)),
        undone,
      );
    },
    ROWS,
  );
  benchmark(
    "record 1,000 steps in a history of 100",
    () => {
      let history: GridHistory = createGridHistory();
      for (let step = 0; step < 1000; step += 1) {
        const entry = transactions.at(step % TRANSACTIONS) ?? transaction(0);
        history = recordGridHistory(history, { transaction: entry, inverse: entry, reversibility: "reversible" });
      }
    },
    ROWS,
  );
});
