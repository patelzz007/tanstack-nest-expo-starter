// @vitest-environment jsdom
// The workbook scenarios' shared parts: a workbook sheet as records and as an extra sheet, a document's records laid
// over earlier ones, the preset with features swapped in, the input-cell validator, and the intro above a sheet.
import type { ShowcaseWorkbook } from "@repo/contracts/showcase";
import { createGridDocument, createGridRecordModel } from "@repo/ui-kit-logic";
import { formatting, validation } from "@repo/ui/components/spreadsheet";
import { cleanup, render, screen } from "@testing-library/react";
import * as React from "react";
import { afterEach, describe, expect, it } from "vite-plus/test";

import {
  documentRecords,
  extraSheet,
  inputCellValidator,
  mergeRecords,
  numberOf,
  presetWith,
  recordColumn,
  recordValueOf,
  parseWorkbook,
  ScenarioSheetIntro,
  ScenarioWorkbookGate,
  sheetColumn,
  sheetRecords,
  splitFirst,
  textOf,
  workbookSheet,
} from "@/features/showcase/examples/spreadsheet/spreadsheet-scenario-parts";

import { fakeShowcaseApi, NO_ROWS } from "../../../../../../test/showcase/fake-showcase-api";
import { storedDataset } from "../../../../../../test/showcase/stored-showcase-data";

const WORKBOOK: ShowcaseWorkbook = {
  sheets: [{ id: "s", name: "S", rowIds: ["a", "b"], columnIds: ["x", "y"] }],
  cells: [
    { cell: { sheetId: "s", rowId: "a", columnId: "x" }, input: { kind: "number", value: 2 } },
    { cell: { sheetId: "s", rowId: "a", columnId: "y" }, input: { kind: "formula", text: "=A1*2" } },
    { cell: { sheetId: "s", rowId: "b", columnId: "x" }, input: { kind: "boolean", value: true } },
    { cell: { sheetId: "s", rowId: "b", columnId: "y" }, input: { kind: "empty" } },
    { cell: { sheetId: "s", rowId: "c", columnId: "x" }, input: { kind: "text", value: "lost" } },
    { cell: { sheetId: "other", rowId: "a", columnId: "x" }, input: { kind: "text", value: "elsewhere" } },
  ],
  names: [],
  checks: [],
};

afterEach((): void => {
  cleanup();
});

describe("workbook sheets as records", () => {
  it("reads a sheet's inputs in its order, formulas as their text", () => {
    const records = sheetRecords(WORKBOOK, "s");
    expect(records.map((record) => [record.id, [...record.cells]])).toEqual([
      [
        "a",
        [
          ["x", 2],
          ["y", "=A1*2"],
        ],
      ],
      [
        "b",
        [
          ["x", true],
          ["y", null],
        ],
      ],
    ]);
    expect(recordValueOf({ kind: "text", value: "t" })).toBe("t");
    expect(() => workbookSheet(WORKBOOK, "missing")).toThrow('The workbook has no sheet "missing".');
  });

  it("needs a workbook and a first item", () => {
    const stored = { sheets: [{ id: "s", name: "S", rowIds: ["r"], columnIds: ["c"] }], cells: [], names: [], checks: [] };
    expect(parseWorkbook(stored)).toEqual(stored);
    expect(parseWorkbook(null)).toBeNull();
    expect(splitFirst([1, 2, 3])).toEqual({ first: 1, rest: [2, 3] });
    expect(() => splitFirst([])).toThrow("The list is empty.");
  });

  it("reads numbers and text, and nothing else", () => {
    expect(numberOf(3)).toBe(3);
    expect(numberOf("3")).toBeNull();
    expect(numberOf(undefined)).toBeNull();
    expect(textOf("t")).toBe("t");
    expect(textOf(3)).toBeNull();
  });

  it("reads a document's records, and lays them over earlier ones", () => {
    const model = createGridRecordModel(
      ["x"],
      [
        { rowId: "a", values: [{ columnId: "x", value: 5 }] },
        { rowId: "b", values: [] },
      ],
    );
    const records = documentRecords(createGridDocument(model, { mode: "local" }));
    expect(records.map((record) => [record.id, record.cells.get("x") ?? null])).toEqual([
      ["a", 5],
      ["b", null],
    ]);
    const merged = mergeRecords(sheetRecords(WORKBOOK, "s"), records.slice(0, 1));
    expect(merged.map((record) => [record.id, record.cells.get("x"), record.cells.get("y")])).toEqual([
      ["a", 5, "=A1*2"],
      ["b", true, null],
    ]);
    // A cell cleared since wins over what it held.
    const cleared = mergeRecords(merged, [{ id: "b", cells: new Map([["x", null]]) }]);
    expect(cleared.at(1)?.cells.get("x")).toBeNull();
  });

  it("makes columns and extra sheets", () => {
    const column = recordColumn("x", "X");
    expect(column.accessor({ id: "a", cells: new Map([["x", 1]]) }, { rowNumber: 1 })).toBe(1);
    expect(column.accessor({ id: "a", cells: new Map() }, { rowNumber: 1 })).toBeNull();
    expect(sheetColumn("x", { label: "X" })).toMatchObject({
      id: "x",
      label: "X",
      readOnly: false,
      formulas: false,
      format: null,
    });
    expect(sheetColumn("x", { label: "X", format: { type: "number" } }).format).toMatchObject({ type: "number" });
    const sheet = extraSheet("e", "E", sheetRecords(WORKBOOK, "s"), [sheetColumn("x", { label: "X" })]);
    expect(sheet.rows.at(0)).toEqual({
      rowId: "a",
      values: [
        { columnId: "x", value: 2 },
        { columnId: "y", value: "=A1*2" },
      ],
    });
  });
});

describe("features and validation", () => {
  it("swaps the preset's own feature for a configured one and adds others", () => {
    const rules = presetWith(formatting({ currency: "MYR" }), validation({ validator: {} }));
    expect(rules.map((feature) => feature.id)).toEqual([
      "range-selection",
      "clipboard",
      "editing",
      "history",
      "fill-handle",
      "formulas",
      "sheets",
      "formatting",
      "validation",
    ]);
  });

  it("refuses cells that are not inputs and checks the inputs' values", () => {
    const cell = { sheetId: "s", rowId: "a", columnId: "x", value: 1, text: "1" };
    const open = inputCellValidator({ isInput: () => true, refusal: "No." });
    expect(open.validate?.(cell)).toEqual({ ok: true });
    const closed = inputCellValidator({ isInput: () => false, refusal: "No." });
    expect(closed.validate?.(cell)).toEqual({ ok: false, message: "No." });
    const checked = inputCellValidator({ isInput: () => true, refusal: "No.", check: () => ({ ok: false, message: "Bad." }) });
    expect(checked.validate?.(cell)).toEqual({ ok: false, message: "Bad." });
  });
});

describe("ScenarioSheetIntro", () => {
  it("says what to try and which cells are inputs, with controls beside", () => {
    render(
      <ScenarioSheetIntro tryThis="Type a number." inputs="the blue cells.">
        <button type="button">Pick</button>
      </ScenarioSheetIntro>,
    );
    expect(screen.getByText("Type a number.")).toBeTruthy();
    expect(screen.getByText("the blue cells.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Pick" })).toBeTruthy();
  });
});

describe("ScenarioWorkbookGate", () => {
  it("says there is nothing to edit when the dataset came back without a workbook", async () => {
    const stored = storedDataset("stock-mix").meta;
    const fake = fakeShowcaseApi(NO_ROWS, { meta: () => ({ ...stored, workbook: null }) });
    render(
      <React.Suspense fallback={null}>
        <ScenarioWorkbookGate datasetId="stock-mix" label="stock mix">
          {(): React.JSX.Element => <p>The sheet</p>}
        </ScenarioWorkbookGate>
      </React.Suspense>,
      { wrapper: fake.Providers },
    );
    expect(await screen.findByText("No workbook to show")).toBeTruthy();
    expect(screen.getByText(/^The stock mix dataset came back without its workbook/u)).toBeTruthy();
    expect(screen.queryByText("The sheet")).toBeNull();
  });
});
