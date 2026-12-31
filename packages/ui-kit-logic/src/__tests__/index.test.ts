import { describe, expect, it } from "vite-plus/test";

import * as kit from "../index";

describe("the package entry point", () => {
  it("exports the shared values the components import beside the component rules", () => {
    expect([kit.createFilterQuery, kit.encodeQr, kit.formatMessage, kit.isBrowserRuntime, kit.itemAt].every(Boolean)).toBe(true);
    expect(kit.MS_PER_DAY).toBe(86_400_000);
    expect([kit.parseCsv, kit.writeCsv, kit.parseTsvClipboard, kit.createCsvParser].every(Boolean)).toBe(true);
  });

  it("exports the data grid's formula engine beside the old spreadsheet formulas", () => {
    const engine = kit.createFormulaEngine({ sheets: [{ id: "s", name: "Sheet1", rowIds: ["r"], columnIds: ["c"] }] });
    engine.execute(kit.setFormulaCellInput({ sheetId: "s", rowId: "r", columnId: "c" }, kit.readFormulaCellInput("=0.1+0.2")));
    expect(engine.displayTextOf({ sheetId: "s", rowId: "r", columnId: "c" })).toBe("0.3");
    expect(kit.parseSpreadsheetFormula("=1").kind).toBe("number");
  });
});
