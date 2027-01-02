// @vitest-environment jsdom
// A sheet of a dataset's workbook on the API (#51, D22): read in the sheet's order, its cells saved in one change,
// and the columns that are fields of the dataset's rows saved as row changes.
import type { GridQuery } from "@repo/contracts";
import { gridTransactionCommand, type GridModelChange, type GridTransactionCommand } from "@repo/ui-kit-logic";
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import {
  useShowcaseWorkbookCommands,
  useShowcaseWorkbookSheet,
  workbookSheetWrites,
} from "@/features/showcase/application/showcase-workbook-sheet";

import { liveExamplesApi } from "../../../../test/showcase/live-showcase-api";

/** A cell that changed to `value`. */
function cell(rowId: string, columnId: string, value: string | number | null): GridModelChange {
  return { kind: "cell", rowId, columnId, previous: null, value };
}

/** The command of a save that made `changes`. */
function saved(changes: readonly GridModelChange[]): GridTransactionCommand {
  return gridTransactionCommand({ id: "t-1", origin: "edit", commands: [{ type: "clear-cells", cells: [] }] }, changes);
}

const OUTLOOK_ROW = z.object({ id: z.string() }).loose();
const CONFIDENCE: ReadonlySet<string> = new Set(["confidence"]);

describe("a workbook's sheet on the API", () => {
  it("sends the sheet's cells in one change and a field of the rows as its row's change", () => {
    expect(
      workbookSheetWrites(
        "retail-pnl-outlook",
        "outlook",
        saved([cell("rev", "oct", 12), cell("rev", "confidence", "High"), cell("cogs", "oct", "=B2*2")]),
        CONFIDENCE,
      ),
    ).toEqual([
      {
        kind: "changeCells",
        datasetId: "retail-pnl-outlook",
        sheetId: "outlook",
        changes: [
          { rowId: "rev", columnId: "oct", value: 12 },
          { rowId: "cogs", columnId: "oct", value: "=B2*2" },
        ],
      },
      { datasetId: "retail-pnl-outlook", rowId: "rev", columnId: "confidence", changes: { confidence: "High" }, version: null },
    ]);
    expect(workbookSheetWrites("quote-lines", "quote", saved([]))).toEqual([]);
    const lower = (_columnId: string, value: string | number | boolean | null): string | number | boolean | null =>
      String(value).toLowerCase();
    expect(
      workbookSheetWrites("retail-pnl-outlook", "outlook", saved([cell("rev", "confidence", "HIGH")]), CONFIDENCE, lower),
    ).toEqual([
      { datasetId: "retail-pnl-outlook", rowId: "rev", columnId: "confidence", changes: { confidence: "high" }, version: null },
    ]);
    expect(workbookSheetWrites("quote-lines", "quote", saved([{ kind: "row-deleted", rowId: "q-1", index: 0 }]))).toBeNull();
  });

  it("reads the sheet in its order through the API, and saves a cell there", async () => {
    const api = liveExamplesApi();
    const { result } = renderHook(
      () => ({
        sheet: useShowcaseWorkbookSheet("quote-lines", "quote", OUTLOOK_ROW),
        saves: useShowcaseWorkbookCommands("quote-lines", "quote"),
      }),
      { wrapper: api.Providers },
    );
    const query: GridQuery = {
      sorting: [],
      filter: null,
      search: "",
      grouping: [],
      pagination: { kind: "offset", pageIndex: 0, pageSize: 2 },
    };

    expect(result.current.sheet.capabilities.sorting).toBe(false);
    expect(await result.current.sheet.load(query, {})).toMatchObject({
      ok: true,
      value: { rows: [{ id: "q-1", total: "=B1*C1" }, { id: "q-2" }], total: 7 },
    });
    expect(await result.current.saves.execute(saved([cell("q-4", "total", "=B4*C4")]), {})).toEqual({
      kind: "applied",
      commandId: "t-1",
    });
    expect(api.cells).toEqual([
      { datasetId: "quote-lines", sheetId: "quote", changes: [{ rowId: "q-4", columnId: "total", value: "=B4*C4" }] },
    ]);
    expect(await result.current.sheet.load(query, {})).toMatchObject({ ok: true });
  });
});
