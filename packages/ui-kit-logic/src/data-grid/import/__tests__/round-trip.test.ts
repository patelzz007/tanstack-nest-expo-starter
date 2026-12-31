// Spec 11.4: exporting a typed table and importing it again gives the same typed values. JSON keeps every value
// exactly. The workbook model keeps them too, except that text is cleaned of characters XML cannot hold and guarded
// against formula injection (the apostrophe stays on import: it is safe, and the person sees what the file holds).
// The real ExcelJS round trip is tested beside its adapter in packages/ui.

import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import type { ColumnValueType, DocumentValue } from "../../export/document-value";
import { writeJsonTable } from "../../export/json-format";
import { createTableDocument, type DocumentColumn, type TableDocument } from "../../export/table-document";
import { withoutXmlUnsafeCharacters } from "../../export/text-safety";
import { tableDocumentToSheet, type WorkbookRow } from "../../export/workbook-model";
import { guardFormulaText } from "../../security/formula-guard";
import { parseJsonTable } from "../json-import";
import { sheetTable } from "../workbook-import";
import { PARSE_CONTEXT } from "./import-fixtures";

// A day inside the spreadsheet range at each end, so the instant is in range in every zone (outside it a date is
// exported as ISO text, which workbook-model tests).
const FIRST_INSTANT = Date.UTC(1900, 0, 2);
const LAST_INSTANT = Date.UTC(9999, 11, 30, 23, 59, 59, 999);

/** An arbitrary value of a column of `type`, or empty. */
function valueOf(type: ColumnValueType): fc.Arbitrary<DocumentValue> {
  const empty = fc.constant<DocumentValue>({ kind: "empty" });
  switch (type) {
    case "text": {
      return fc.oneof(
        empty,
        fc.string({ minLength: 1, maxLength: 12 }).map((text: string): DocumentValue => ({ kind: "text", text })),
      );
    }
    case "number": {
      return fc.oneof(
        empty,
        fc
          .double({ noNaN: true, noDefaultInfinity: true })
          .map((number: number): DocumentValue => ({ kind: "number", number: number === 0 ? 0 : number })),
      );
    }
    case "boolean": {
      return fc.oneof(
        empty,
        fc.boolean().map((boolean: boolean): DocumentValue => ({ kind: "boolean", boolean })),
      );
    }
    case "date": {
      return fc.oneof(
        empty,
        fc
          .integer({ min: FIRST_INSTANT, max: LAST_INSTANT })
          .map((epochMs: number): DocumentValue => ({ kind: "date", epochMs })),
      );
    }
  }
}

/** An arbitrary typed table: one to five columns, up to twelve rows. */
const TYPED_TABLE: fc.Arbitrary<TableDocument> = fc
  .array(fc.constantFrom<ColumnValueType>("text", "number", "boolean", "date"), { minLength: 1, maxLength: 5 })
  .chain((types: readonly ColumnValueType[]) =>
    fc
      .array(fc.tuple(...types.map(valueOf)), { maxLength: 12 })
      .map((rows: readonly (readonly DocumentValue[])[]): TableDocument => {
        const columns = types.map((type: ColumnValueType, index: number): DocumentColumn => ({
          id: `c${String(index)}`,
          header: `Column ${String(index)}`,
          type,
          widthHint: null,
          formulas: false,
        }));
        return createTableDocument({
          title: "Round trip",
          columns,
          rows: rows.map((values, index: number) => ({
            kind: "data",
            id: `r${String(index)}`,
            depth: 0,
            cells: values.map((value: DocumentValue) => ({ value, text: "" })),
          })),
        }).document;
      }),
  );

/** The values of each row of a document. */
function documentValues(document: TableDocument): DocumentValue[][] {
  return document.rows.map((row) => row.cells.map((cell) => cell.value));
}

/** What the workbook keeps of a value: text cleaned and guarded, the rest unchanged. */
function workbookKept(value: DocumentValue): DocumentValue {
  if (value.kind !== "text") {
    return value;
  }
  const text = guardFormulaText(withoutXmlUnsafeCharacters(value.text));
  return text.length === 0 ? { kind: "empty" } : { kind: "text", text };
}

describe("export then import", () => {
  it("through JSON preserves every typed value and the column types", () => {
    fc.assert(
      fc.property(TYPED_TABLE, (document: TableDocument) => {
        const parsed = parseJsonTable(
          new TextEncoder().encode(writeJsonTable(document, { values: "raw", formulas: "keep" })),
          PARSE_CONTEXT,
        );
        expect(parsed.ok && parsed.table.columnTypes).toEqual(document.columns.map((column) => column.type));
        expect(parsed.ok && parsed.table.rows.map((row) => row.cells)).toEqual(documentValues(document));
      }),
    );
  });

  it("through the workbook model preserves every typed value, in any zone", () => {
    fc.assert(
      fc.property(
        TYPED_TABLE,
        fc.constantFrom("UTC", "Asia/Kuala_Lumpur", "America/New_York"),
        (document: TableDocument, timeZone: string) => {
          const { sheet } = tableDocumentToSheet(document, "S", { values: "raw", formulas: "keep", timeZone });
          const read = sheetTable({ name: sheet.name, rows: sheet.rows.map((row: WorkbookRow) => row.cells) }, timeZone);
          const expected = documentValues(document)
            .map((values) => values.map(workbookKept))
            .filter((values) => values.some((value) => value.kind !== "empty"));
          expect(read.table.headers).toEqual(document.columns.map((column) => column.header));
          expect(read.table.rows.map((row) => row.cells)).toEqual(expected);
        },
      ),
    );
  });
});
