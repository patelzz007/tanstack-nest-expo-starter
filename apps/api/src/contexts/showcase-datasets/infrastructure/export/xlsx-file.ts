// The Excel writer of an export, with ExcelJS: one sheet named after the title, the headings bold on grey and frozen,
// numbers as numbers (money in whole minor units, as the grid holds it), instants as dates of the viewer's wall clock,
// booleans as booleans, and text guarded against formula injection (spec §10), as the kit's workbook writer does.
import { formulaSafeText } from "@repo/grid-engine";
import ExcelJS from "exceljs";

import type {
  DatasetExportCell,
  DatasetExportColumn,
  DatasetExportSheet,
  DatasetFileContent,
} from "../../application/ports/showcase-datasets.js";
import { excelSerial } from "./excel-serial.js";

/** The number format of dates: ISO-like, the same in every locale, as the kit writes them. */
export const XLSX_DATE_FORMAT = "yyyy-mm-dd hh:mm:ss";
/** The fill of the heading row: a light grey. */
const HEADER_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF2F2F2" } } satisfies ExcelJS.Fill;
/** The most characters a sheet name holds, and the characters it cannot. */
const MAX_SHEET_NAME_LENGTH = 31;
const SHEET_NAME_UNSAFE = /[[\]:*?/\\]/gu;
/** The narrowest and widest a column is made, in characters. */
const MIN_WIDTH = 8;
const MAX_WIDTH = 50;
/** How many rows a column's width is measured on. */
const WIDTH_SAMPLE = 200;
/** Characters an XML part cannot hold (XML 1.0 §2.2), which would damage the file. */
const XML_UNSAFE = /[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu;

/** The title as a sheet name a spreadsheet accepts. */
export function sheetName(title: string): string {
  const name = title.replace(SHEET_NAME_UNSAFE, " ").trim().slice(0, MAX_SHEET_NAME_LENGTH).trim();
  return name === "" ? "Export" : name;
}

/** A cell's value as the workbook holds it, for a column of `kind`. */
function cellValue(cell: DatasetExportCell, column: DatasetExportColumn, timeZone: string): ExcelJS.CellValue {
  const { value } = cell;
  if (value === null) return null;
  if (column.kind === "instant") {
    const serial = excelSerial(Number(value), timeZone);
    return serial ?? formulaSafeText(cell.text);
  }
  if (column.kind === "number" || column.kind === "boolean") return value;
  return formulaSafeText(cell.text.replace(XML_UNSAFE, ""));
}

/** A column's width: its heading's or its widest text among the first rows, bounded. */
function widthOf(index: number, header: string, rows: readonly (readonly DatasetExportCell[])[]): number {
  const widest = rows
    .slice(0, WIDTH_SAMPLE)
    .reduce((most: number, row): number => Math.max(most, row.at(index)?.text.length ?? 0), header.length);
  return Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, widest + 2));
}

/** A sheet as the bytes of an Excel workbook. */
export async function xlsxFile(sheet: DatasetExportSheet, title: string, timeZone: string): Promise<DatasetFileContent> {
  const rows = [...sheet.rows];
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet(sheetName(title), { views: [{ state: "frozen", ySplit: 1 }] });
  for (const [index, column] of sheet.columns.entries()) {
    const target = worksheet.getColumn(index + 1);
    target.width = widthOf(index, column.header, rows);
    if (column.kind === "instant") target.numFmt = XLSX_DATE_FORMAT;
  }
  const heading = worksheet.addRow(sheet.columns.map((column: DatasetExportColumn): string => formulaSafeText(column.header)));
  heading.font = { bold: true };
  heading.eachCell((cell: ExcelJS.Cell): void => {
    cell.fill = HEADER_FILL;
  });
  for (const row of rows) {
    worksheet.addRow(
      sheet.columns.map((column: DatasetExportColumn, index: number): ExcelJS.CellValue => {
        const cell = row.at(index);
        return cell === undefined ? null : cellValue(cell, column, timeZone);
      }),
    );
  }
  // ExcelJS types its buffer as an ArrayBuffer; in Node it is a Buffer. Either way the bytes are copied out.
  return { kind: "bytes", bytes: new Uint8Array(await workbook.xlsx.writeBuffer()) };
}
