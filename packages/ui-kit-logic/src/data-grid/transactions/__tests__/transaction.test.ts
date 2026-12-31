import { describe, expect, it } from "vite-plus/test";

import {
  GRID_MAX_COMMAND_ROWS,
  GRID_MAX_TRANSACTION_CELLS,
  GRID_MAX_TRANSACTION_COMMANDS,
  GridCommandSchema,
  GridTransactionSchema,
  type GridCommand,
} from "../commands";
import { areGridModelsEqual, gridCellValue, gridModelSnapshot } from "../record-model";
import { applyGridTransaction } from "../transaction";
import { applied, setCell, sheet, tx } from "./transactions-test-kit";

const model = sheet([
  ["Apple", 3],
  ["Bean", 5],
  ["Corn", 8],
]);

/** The error code a single command is refused with. */
function refusal(command: GridCommand): string | null {
  const result = applyGridTransaction(model, tx("t", [command]), {});
  return result.ok ? null : result.error.code;
}

/** Undoing a transaction restores the model exactly. */
function expectUndoRestores(command: GridCommand): void {
  const done = applied(model, tx("t", [command]));
  const undone = applied(done.model, done.inverse);
  expect(areGridModelsEqual(undone.model, model)).toBe(true);
}

describe("cell commands", () => {
  it("sets cells and undoes them, a cell written twice restoring its first value", () => {
    const done = applied(
      model,
      tx("t", [
        {
          type: "set-cells",
          cells: [
            { rowId: "r0", columnId: "qty", value: 4 },
            { rowId: "r0", columnId: "qty", value: 9 },
          ],
        },
      ]),
    );
    expect(gridCellValue(done.model, "r0", "qty")).toBe(9);
    expect(done.changes).toEqual([{ kind: "cell", rowId: "r0", columnId: "qty", previous: 3, value: 9 }]);
    expect(done.inverse.commands).toEqual([{ type: "set-cells", cells: [{ rowId: "r0", columnId: "qty", value: 3 }] }]);
    expect(done.inverse.id).toBe("t:inverse");
    expect(done.reversibility).toBe("reversible");
    expect(gridCellValue(model, "r0", "qty")).toBe(3);
  });

  it("reports no change and no inverse for a write of the same value", () => {
    const done = applied(model, tx("t", [setCell("r0", "qty", 3)]));
    expect(done.changes).toEqual([]);
    expect(done.inverse.commands).toEqual([{ type: "set-cells", cells: [] }]);
  });

  it("clears and pastes cells, both undoable", () => {
    const cleared = applied(model, tx("t", [{ type: "clear-cells", cells: [{ rowId: "r1", columnId: "name" }] }]));
    expect(gridCellValue(cleared.model, "r1", "name")).toBeNull();
    expectUndoRestores({ type: "clear-cells", cells: [{ rowId: "r1", columnId: "name" }] });
    expectUndoRestores({ type: "paste-cells", cells: [{ rowId: "r2", columnId: "due", value: 20_000 }] });
  });

  it("refuses an unknown row or column, and too many cells", () => {
    expect(refusal(setCell("zz", "qty", 1))).toBe("unknown-row");
    expect(refusal(setCell("r0", "zz", 1))).toBe("unknown-column");
    const huge = Array.from({ length: GRID_MAX_TRANSACTION_CELLS + 1 }, () => ({ rowId: "r0", columnId: "qty", value: 1 }));
    expect(refusal({ type: "set-cells", cells: huge })).toBe("too-large");
  });
});

describe("fill", () => {
  it("fills down a series from the source rows, per column", () => {
    const done = applied(
      sheet([
        ["Item 1", 1],
        ["Item 2", 2],
        ["", 0],
        ["", 0],
      ]),
      tx("t", [
        {
          type: "fill-range",
          direction: "down",
          mode: "series",
          source: { rowIds: ["r0", "r1"], columnIds: ["name", "qty"] },
          target: { rowIds: ["r2", "r3"], columnIds: ["name", "qty"] },
        },
      ]),
    );
    expect(gridModelSnapshot(done.model).slice(2)).toEqual([
      {
        rowId: "r2",
        values: [
          { columnId: "name", value: "Item 3" },
          { columnId: "qty", value: 3 },
        ],
      },
      {
        rowId: "r3",
        values: [
          { columnId: "name", value: "Item 4" },
          { columnId: "qty", value: 4 },
        ],
      },
    ]);
  });

  it("fills up nearest first, and copies with Ctrl/Cmd+D", () => {
    const up = applied(
      model,
      tx("t", [
        {
          type: "fill-range",
          direction: "up",
          mode: "series",
          source: { rowIds: ["r1", "r2"], columnIds: ["qty"] },
          target: { rowIds: ["r0"], columnIds: ["qty"] },
        },
      ]),
    );
    expect(gridCellValue(up.model, "r0", "qty")).toBe(2);
    const copy = applied(
      model,
      tx("t", [
        {
          type: "fill-range",
          direction: "down",
          mode: "copy",
          source: { rowIds: ["r0"], columnIds: ["name", "qty"] },
          target: { rowIds: ["r1", "r2"], columnIds: ["name", "qty"] },
        },
      ]),
    );
    expect(gridModelSnapshot(copy.model).map((row) => row.values)).toEqual([
      [
        { columnId: "name", value: "Apple" },
        { columnId: "qty", value: 3 },
      ],
      [
        { columnId: "name", value: "Apple" },
        { columnId: "qty", value: 3 },
      ],
      [
        { columnId: "name", value: "Apple" },
        { columnId: "qty", value: 3 },
      ],
    ]);
  });

  it("fills right and left along rows, with the column's fill kind", () => {
    const dated = sheet([["a", 1]]);
    const right = applyGridTransaction(
      dated,
      tx("t", [
        {
          type: "fill-range",
          direction: "right",
          mode: "series",
          source: { rowIds: ["r0"], columnIds: ["qty"] },
          target: { rowIds: ["r0"], columnIds: ["due"] },
        },
      ]),
      { fillKind: (columnId) => (columnId === "qty" ? "date" : "auto") },
    );
    expect(right.ok ? gridCellValue(right.model, "r0", "due") : null).toBe(2);
    const left = applied(
      dated,
      tx("t", [
        {
          type: "fill-range",
          direction: "left",
          mode: "copy",
          source: { rowIds: ["r0"], columnIds: ["qty"] },
          target: { rowIds: ["r0"], columnIds: ["name"] },
        },
      ]),
    );
    expect(gridCellValue(left.model, "r0", "name")).toBe(1);
    const leftSeries = applyGridTransaction(
      dated,
      tx("t", [
        {
          type: "fill-range",
          direction: "left",
          mode: "series",
          source: { rowIds: ["r0"], columnIds: ["qty"] },
          target: { rowIds: ["r0"], columnIds: ["name"] },
        },
      ]),
      { fillKind: () => "date" },
    );
    expect(leftSeries.ok ? gridCellValue(leftSeries.model, "r0", "name") : null).toBe(0);
  });

  it("asks the column how it fills for a fill down", () => {
    const down = applyGridTransaction(
      model,
      tx("t", [
        {
          type: "fill-range",
          direction: "down",
          mode: "series",
          source: { rowIds: ["r0"], columnIds: ["qty"] },
          target: { rowIds: ["r1"], columnIds: ["qty"] },
        },
      ]),
      { fillKind: () => "date" },
    );
    expect(down.ok ? gridCellValue(down.model, "r1", "qty") : null).toBe(4);
  });

  it("shifts formulas through the formula filler", () => {
    const formulas = applyGridTransaction(
      sheet([
        ["=B1", 0],
        ["", 0],
      ]),
      tx("t", [
        {
          type: "fill-range",
          direction: "down",
          mode: "series",
          source: { rowIds: ["r0"], columnIds: ["name"] },
          target: { rowIds: ["r1"], columnIds: ["name"] },
        },
      ]),
      { formulaFiller: { shift: (formula, offset) => `${formula}+${String(offset.rows)}` } },
    );
    expect(formulas.ok ? gridCellValue(formulas.model, "r1", "name") : null).toBe("=B1+1");
  });

  it("refuses a target that does not line up with the source, or unknown cells, and undoes a fill", () => {
    expect(
      refusal({
        type: "fill-range",
        direction: "down",
        mode: "copy",
        source: { rowIds: ["r0"], columnIds: ["qty"] },
        target: { rowIds: ["r1"], columnIds: ["name"] },
      }),
    ).toBe("invalid-fill");
    expect(
      refusal({
        type: "fill-range",
        direction: "right",
        mode: "copy",
        source: { rowIds: ["r0"], columnIds: ["qty"] },
        target: { rowIds: ["r1"], columnIds: ["due"] },
      }),
    ).toBe("invalid-fill");
    expect(
      refusal({
        type: "fill-range",
        direction: "down",
        mode: "copy",
        source: { rowIds: ["zz"], columnIds: ["qty"] },
        target: { rowIds: ["r1"], columnIds: ["qty"] },
      }),
    ).toBe("unknown-row");
    expect(
      refusal({
        type: "fill-range",
        direction: "down",
        mode: "copy",
        source: { rowIds: ["r0"], columnIds: ["qty"] },
        target: { rowIds: ["zz"], columnIds: ["qty"] },
      }),
    ).toBe("unknown-row");
    expectUndoRestores({
      type: "fill-range",
      direction: "down",
      mode: "copy",
      source: { rowIds: ["r0"], columnIds: ["qty"] },
      target: { rowIds: ["r1", "r2"], columnIds: ["qty"] },
    });
  });
});

describe("row commands", () => {
  it("inserts rows at their indices and undoes the insert", () => {
    const done = applied(
      model,
      tx("t", [
        {
          type: "insert-rows",
          rows: [
            { rowId: "z", index: 3, values: [] },
            { rowId: "x", index: 0, values: [{ columnId: "name", value: "X" }] },
          ],
        },
      ]),
    );
    expect(done.model.rowIds).toEqual(["x", "r0", "r1", "z", "r2"]);
    expect(done.changes).toEqual([
      { kind: "row-inserted", rowId: "x", index: 0 },
      { kind: "row-inserted", rowId: "z", index: 3 },
    ]);
    expectUndoRestores({ type: "insert-rows", rows: [{ rowId: "z", index: 3, values: [] }] });
  });

  it("refuses a duplicate id, an index past the end, an unknown column and too many rows", () => {
    expect(refusal({ type: "insert-rows", rows: [{ rowId: "r0", index: 0, values: [] }] })).toBe("duplicate-row");
    expect(
      refusal({
        type: "insert-rows",
        rows: [
          { rowId: "n", index: 0, values: [] },
          { rowId: "n", index: 1, values: [] },
        ],
      }),
    ).toBe("duplicate-row");
    expect(refusal({ type: "insert-rows", rows: [{ rowId: "n", index: 4, values: [] }] })).toBe("invalid-index");
    expect(refusal({ type: "insert-rows", rows: [{ rowId: "n", index: 0, values: [{ columnId: "zz", value: 1 }] }] })).toBe(
      "unknown-column",
    );
    const many = Array.from({ length: GRID_MAX_COMMAND_ROWS + 1 }, (_, index) => ({
      rowId: `n${String(index)}`,
      index,
      values: [],
    }));
    expect(refusal({ type: "insert-rows", rows: many })).toBe("too-large");
  });

  it("deletes rows and puts them back where they were, with their values", () => {
    const done = applied(model, tx("t", [{ type: "delete-rows", rowIds: ["r2", "r0"] }]));
    expect(done.model.rowIds).toEqual(["r1"]);
    expect(done.changes).toEqual([
      { kind: "row-deleted", rowId: "r0", index: 0 },
      { kind: "row-deleted", rowId: "r2", index: 2 },
    ]);
    expectUndoRestores({ type: "delete-rows", rowIds: ["r2", "r0"] });
    expect(refusal({ type: "delete-rows", rowIds: ["zz"] })).toBe("unknown-row");
    expect(refusal({ type: "delete-rows", rowIds: Array.from({ length: GRID_MAX_COMMAND_ROWS + 1 }, () => "r0") })).toBe(
      "too-large",
    );
  });

  it("updates several columns of several rows, and undoes it as a row update", () => {
    const done = applied(
      model,
      tx("t", [
        {
          type: "update-rows",
          rows: [
            {
              rowId: "r1",
              values: [
                { columnId: "name", value: "Bun" },
                { columnId: "qty", value: 6 },
              ],
            },
          ],
        },
      ]),
    );
    expect(done.inverse.commands).toEqual([
      {
        type: "update-rows",
        rows: [
          {
            rowId: "r1",
            values: [
              { columnId: "name", value: "Bean" },
              { columnId: "qty", value: 5 },
            ],
          },
        ],
      },
    ]);
    expectUndoRestores({ type: "update-rows", rows: [{ rowId: "r1", values: [{ columnId: "due", value: 1 }] }] });
    expect(refusal({ type: "update-rows", rows: [{ rowId: "zz", values: [{ columnId: "qty", value: 1 }] }] })).toBe(
      "unknown-row",
    );
    expect(
      refusal({
        type: "update-rows",
        rows: Array.from({ length: GRID_MAX_COMMAND_ROWS + 1 }, () => ({ rowId: "r0", values: [] })),
      }),
    ).toBe("too-large");
  });
});

describe("bulk actions", () => {
  const archive = (target: Extract<GridCommand, { type: "apply-bulk-action" }>["target"], confirmed: boolean): GridCommand => ({
    type: "apply-bulk-action",
    action: "archive",
    target,
    confirmation: confirmed && target.kind === "all-matching" ? { queryKey: target.queryKey, count: target.count } : null,
    values: [{ columnId: "due", value: 1 }],
  });

  it("writes picked rows that are loaded, and is reversible when it reached only loaded rows", () => {
    const done = applied(model, tx("t", [archive({ kind: "rows", rowIds: ["r0", "r2"] }, false)]));
    expect(gridCellValue(done.model, "r0", "due")).toBe(1);
    expect(gridCellValue(done.model, "r1", "due")).toBeNull();
    expect(done.reversibility).toBe("reversible");
    const offPage = applied(model, tx("t", [archive({ kind: "rows", rowIds: ["r0", "elsewhere"] }, false)]));
    expect(offPage.reversibility).toBe("irreversible");
  });

  it("refuses everything matching without the confirmed count, and is irreversible once confirmed", () => {
    const target = { kind: "all-matching", queryKey: "q1", excludedRowIds: ["r1"], count: 20_000 } satisfies Extract<
      GridCommand,
      { type: "apply-bulk-action" }
    >["target"];
    expect(refusal(archive(target, false))).toBe("unconfirmed-bulk-action");
    const done = applied(model, tx("t", [archive(target, true)]));
    expect([gridCellValue(done.model, "r0", "due"), gridCellValue(done.model, "r1", "due")]).toEqual([1, null]);
    expect(done.reversibility).toBe("irreversible");
  });

  it("is irreversible when it changes nothing visible, and refuses unknown columns and too many cells", () => {
    const silent = applied(
      model,
      tx("t", [
        { type: "apply-bulk-action", action: "remind", target: { kind: "rows", rowIds: ["r0"] }, confirmation: null, values: [] },
      ]),
    );
    expect(silent.reversibility).toBe("irreversible");
    expect(
      refusal({
        type: "apply-bulk-action",
        action: "x",
        target: { kind: "rows", rowIds: ["r0"] },
        confirmation: null,
        values: [{ columnId: "zz", value: 1 }],
      }),
    ).toBe("unknown-column");
    const wide = Array.from({ length: GRID_MAX_TRANSACTION_CELLS / 2 + 1 }, () => ({ columnId: "qty", value: 1 }));
    expect(
      refusal({
        type: "apply-bulk-action",
        action: "x",
        target: { kind: "rows", rowIds: ["r0", "r1"] },
        confirmation: null,
        values: wide,
      }),
    ).toBe("too-large");
  });
});

describe("transactions", () => {
  it("applies all commands or none, naming the one that refused", () => {
    const result = applyGridTransaction(model, tx("t", [setCell("r0", "qty", 1), setCell("zz", "qty", 1)]), {});
    expect(result).toEqual({ ok: false, error: { code: "unknown-row", rowId: "zz" }, commandIndex: 1 });
    expect(gridCellValue(model, "r0", "qty")).toBe(3);
  });

  it("undoes a multi-command transaction in reverse order", () => {
    const done = applied(
      model,
      tx("t", [{ type: "insert-rows", rows: [{ rowId: "n", index: 0, values: [] }] }, setCell("n", "qty", 2)]),
    );
    expect(done.inverse.commands.map((command) => command.type)).toEqual(["set-cells", "delete-rows"]);
    expect(areGridModelsEqual(applied(done.model, done.inverse).model, model)).toBe(true);
  });

  it("is irreversible when the transaction says so", () => {
    expect(applied(model, { ...tx("t", [setCell("r0", "qty", 1)]), irreversible: true }).reversibility).toBe("irreversible");
  });

  it("refuses too many commands", () => {
    const commands = Array.from({ length: GRID_MAX_TRANSACTION_COMMANDS + 1 }, () => setCell("r0", "qty", 1));
    expect(applyGridTransaction(model, tx("t", commands), {})).toMatchObject({ ok: false, error: { code: "too-large" } });
  });
});

describe("the command schemas", () => {
  it("parses every command and bounds what it carries", () => {
    const commands: GridCommand[] = [
      setCell("r0", "qty", 1),
      { type: "clear-cells", cells: [{ rowId: "r0", columnId: "qty" }] },
      { type: "paste-cells", cells: [] },
      {
        type: "fill-range",
        direction: "left",
        mode: "copy",
        source: { rowIds: ["r0"], columnIds: ["a"] },
        target: { rowIds: ["r0"], columnIds: ["b"] },
      },
      { type: "insert-rows", rows: [{ rowId: "n", index: 0, values: [] }] },
      { type: "delete-rows", rowIds: ["r0"] },
      { type: "update-rows", rows: [{ rowId: "r0", values: [{ columnId: "qty", value: true }] }] },
      {
        type: "apply-bulk-action",
        action: "a",
        target: { kind: "all-matching", queryKey: "q", excludedRowIds: [], count: null },
        confirmation: { queryKey: "q", count: null },
        values: [],
      },
    ];
    for (const command of commands) {
      expect(GridCommandSchema.parse(command)).toEqual(command);
    }
    expect(GridCommandSchema.safeParse({ type: "set-cells", cells: [{ rowId: "", columnId: "a", value: 1 }] }).success).toBe(
      false,
    );
    expect(GridCommandSchema.safeParse({ type: "drop-table" }).success).toBe(false);
    expect(GridTransactionSchema.safeParse({ id: "t", origin: "edit", commands: [] }).success).toBe(false);
    expect(
      GridTransactionSchema.parse({
        id: "t",
        origin: "paste",
        commands: [setCell("r0", "qty", 1)],
        label: "Paste",
        compensates: "s",
      }),
    ).toMatchObject({ id: "t" });
  });
});

describe("the transactions test kit", () => {
  it("refuses a transaction that does not apply, so a mistaken test fails loudly", () => {
    expect(() => applied(sheet([["a", 1]]), tx("t", [setCell("nope", "qty", 2)]))).toThrow("refused: unknown-row");
  });
});
