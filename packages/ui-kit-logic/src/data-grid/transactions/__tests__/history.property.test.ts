// Spec §11.4: undo followed by redo restores the state, over long sequences of edits rather than one; plus the
// history's bound (answer 48).

import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import type { GridCommand } from "../commands";
import {
  createGridDocument,
  executeGridTransaction,
  redoGridDocument,
  undoGridDocument,
  type GridDocument,
} from "../grid-document";
import { areGridModelsEqual, type GridRecordModel } from "../record-model";
import { applyGridTransaction } from "../transaction";
import { sheet, tx } from "./transactions-test-kit";

type Step =
  | { readonly type: "set"; readonly row: number; readonly column: number; readonly value: number | null }
  | { readonly type: "insert"; readonly at: number }
  | { readonly type: "delete"; readonly row: number }
  | { readonly type: "undo" | "redo" };

const step: fc.Arbitrary<Step> = fc.oneof(
  {
    arbitrary: fc
      .record({ row: fc.nat(), column: fc.nat(), value: fc.option(fc.integer({ min: -5, max: 5 }), { nil: null }) })
      .map((value): Step => ({ type: "set", ...value })),
    weight: 4,
  },
  { arbitrary: fc.nat().map((at): Step => ({ type: "insert", at })), weight: 1 },
  { arbitrary: fc.nat().map((row): Step => ({ type: "delete", row })), weight: 1 },
  { arbitrary: fc.constantFrom<Step>({ type: "undo" }, { type: "redo" }), weight: 3 },
);

const COLUMNS = ["name", "qty", "due"];

/** The command a step makes on the current model, or `null` for undo and redo, or a step with no row to work on. */
function commandOf(model: GridRecordModel, item: Step, serial: number): GridCommand | null {
  const rows = model.rowIds;
  if (item.type === "insert") {
    return {
      type: "insert-rows",
      rows: [{ rowId: `n${String(serial)}`, index: item.at % (rows.length + 1), values: [{ columnId: "qty", value: serial }] }],
    };
  }
  if ((item.type !== "set" && item.type !== "delete") || rows.length === 0) {
    return null;
  }
  const rowId = rows.at(item.row % rows.length) ?? "";
  if (item.type === "delete") {
    return { type: "delete-rows", rowIds: [rowId] };
  }
  return {
    type: "set-cells",
    cells: [{ rowId, columnId: COLUMNS.at(item.column % COLUMNS.length) ?? "qty", value: item.value }],
  };
}

/** Runs the steps on a local document and returns it. */
function run(steps: readonly Step[], limit: number, check: (document: GridDocument) => void): GridDocument {
  let document = createGridDocument(
    sheet([
      ["a", 1],
      ["b", 2],
      ["c", 3],
    ]),
    { mode: "local", historyLimit: limit },
  );
  steps.forEach((item, serial): void => {
    const command = commandOf(document.model, item, serial);
    const result =
      item.type === "undo"
        ? undoGridDocument(document, {}, `u${String(serial)}`)
        : item.type === "redo"
          ? redoGridDocument(document, {}, `r${String(serial)}`)
          : command === null
            ? null
            : executeGridTransaction(document, tx(`t${String(serial)}`, [command]), {});
    if (result !== null && result.ok) {
      document = result.document;
    }
    check(document);
  });
  return document;
}

describe("history properties", () => {
  it("keeps the model equal to replaying the done steps from the start, over long random sequences", () => {
    const initial = sheet([
      ["a", 1],
      ["b", 2],
      ["c", 3],
    ]);
    fc.assert(
      fc.property(fc.array(step, { maxLength: 90 }), (steps): void => {
        run(steps, 100, (document): void => {
          let replayed = initial;
          for (const entry of document.history.past) {
            const result = applyGridTransaction(replayed, entry.transaction, {});
            expect(result.ok).toBe(true);
            replayed = result.ok ? result.model : replayed;
          }
          expect(areGridModelsEqual(replayed, document.model)).toBe(true);
        });
      }),
      { numRuns: 200 },
    );
  });

  it("restores the state exactly when an undo is followed by a redo", () => {
    fc.assert(
      fc.property(fc.array(step, { minLength: 1, maxLength: 60 }), (steps): void => {
        const document = run(steps, 100, () => undefined);
        const undone = undoGridDocument(document, {}, "u");
        if (!undone.ok) {
          return;
        }
        const redone = redoGridDocument(undone.document, {}, "r");
        expect(redone.ok && areGridModelsEqual(redone.document.model, document.model)).toBe(true);
        const again = redone.ok ? undoGridDocument(redone.document, {}, "u2") : undone;
        expect(again.ok && areGridModelsEqual(again.document.model, undone.document.model)).toBe(true);
      }),
      { numRuns: 200 },
    );
  });

  it("never holds more steps than its limit", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 8 }), fc.array(step, { maxLength: 80 }), (limit, steps): void => {
        run(steps, limit, (document): void => {
          expect(document.history.past.length).toBeLessThanOrEqual(limit);
          expect(document.history.future.length).toBeLessThanOrEqual(limit);
        });
      }),
      { numRuns: 200 },
    );
  });
});
