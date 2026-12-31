// The PDF layout of a table document: the text of every cell, the header rows that repeat on each page, group and
// subtotal rows, the totals row and the page setup. A `PdfRenderer` draws it (jsPDF and jspdf-autotable in
// `pdf/table-pdf.ts`); `layoutTextPages` turns it into plain text pages for the zero-dependency `buildTextPdf`
// fallback. No library type appears here.

import { defaultValueText, resolvedValueText } from "./document-value";
import {
  cellForExport,
  type DocumentCell,
  type DocumentColumn,
  type DocumentRow,
  type PageSetup,
  type TableDocument,
} from "./table-document";

/** One cell of the layout: its text, how many columns it spans, and how it aligns. */
export interface PdfLayoutCell {
  readonly text: string;
  readonly span: number;
  readonly align: "left" | "right" | "center";
}

/** One body row: a data row, a group header or a subtotal. */
export interface PdfLayoutRow {
  readonly style: "body" | "group" | "subtotal";
  readonly depth: number;
  readonly cells: readonly PdfLayoutCell[];
}

/** The whole layout. `columnWidths` are hints in characters (`null`: the renderer decides). */
export interface PdfTableLayout {
  readonly title: string;
  readonly page: PageSetup;
  readonly head: readonly (readonly PdfLayoutCell[])[];
  readonly body: readonly PdfLayoutRow[];
  readonly foot: readonly PdfLayoutCell[] | null;
  readonly columnWidths: readonly (number | null)[];
}

/** How values become text: the typed value or its formatted text, and formulas as their text or their result. */
export interface PdfLayoutOptions {
  readonly values: "raw" | "formatted";
  readonly formulas: "keep" | "values";
}

/** Code points below this are C0 control characters. */
const FIRST_PRINTABLE_CODE_POINT = 0x20;
/** DEL and the C1 control characters run from here… */
const FIRST_C1_CODE_POINT = 0x7f;
/** …to here. */
const LAST_C1_CODE_POINT = 0x9f;
/** Spaces of indentation per group level. */
const INDENT_PER_DEPTH = "  ";

/** Whether a character can be drawn: a line feed, or not a control character. */
function isDrawable(character: string): boolean {
  const codePoint = Number(character.codePointAt(0));
  const control = codePoint < FIRST_PRINTABLE_CODE_POINT || (codePoint >= FIRST_C1_CODE_POINT && codePoint <= LAST_C1_CODE_POINT);
  return character === "\n" || !control;
}

/** `text` as a page can draw it: tabs become spaces, line breaks become `\n`, other control characters go. */
export function drawableText(text: string): string {
  const normalised = text.replaceAll("\t", " ").replaceAll("\r\n", "\n").replaceAll("\r", "\n");
  return Array.from(normalised).filter(isDrawable).join("");
}

/** Numbers and dates align right; everything else left. */
function columnAlign(column: DocumentColumn | undefined): "left" | "right" {
  return column?.type === "number" || column?.type === "date" ? "right" : "left";
}

/** The text of a cell under `options`. */
function cellText(cell: DocumentCell, options: PdfLayoutOptions): string {
  const value = cellForExport(cell, options.values);
  return drawableText(options.formulas === "keep" ? defaultValueText(value) : resolvedValueText(value));
}

/** The cells of a row, one per column. */
function rowCells(document: TableDocument, cells: readonly DocumentCell[], options: PdfLayoutOptions): PdfLayoutCell[] {
  return cells.map((cell: DocumentCell, index: number): PdfLayoutCell => ({
    text: cellText(cell, options),
    span: 1,
    align: columnAlign(document.columns.at(index)),
  }));
}

/** Whether every cell of a row is empty. */
function allEmpty(cells: readonly DocumentCell[]): boolean {
  return cells.every((cell: DocumentCell): boolean => cell.value.kind === "empty" && cell.text.length === 0);
}

/** A labelled row: the label (indented by depth) over the whole row when it has no values, else in its first cell. */
function labelledCells(
  document: TableDocument,
  label: string,
  depth: number,
  cells: readonly DocumentCell[],
  options: PdfLayoutOptions,
): PdfLayoutCell[] {
  const text = `${INDENT_PER_DEPTH.repeat(depth)}${drawableText(label)}`;
  if (allEmpty(cells)) {
    return [{ text, span: Math.max(1, document.columns.length), align: "left" }];
  }
  return [{ text, span: 1, align: "left" }, ...rowCells(document, cells, options).slice(1)];
}

/** One body row of the layout. */
function bodyRow(document: TableDocument, row: DocumentRow, options: PdfLayoutOptions): PdfLayoutRow {
  if (row.kind === "data") {
    const cells = rowCells(document, row.cells, options);
    const first = cells.at(0);
    const indented =
      row.depth > 0 && first !== undefined
        ? [{ ...first, text: `${INDENT_PER_DEPTH.repeat(row.depth)}${first.text}` }, ...cells.slice(1)]
        : cells;
    return { style: "body", depth: row.depth, cells: indented };
  }
  return {
    style: row.kind === "group" ? "group" : "subtotal",
    depth: row.depth,
    cells: labelledCells(document, row.label, row.depth, row.cells, options),
  };
}

/**
 * The layout of a document: header-group rows and the header row (repeated on every page when the page setup says
 * so), the body rows, and the totals as the foot.
 *
 * **Design:** pure function.
 */
export function tableDocumentToPdfLayout(document: TableDocument, options: PdfLayoutOptions): PdfTableLayout {
  const groupRows = document.headerGroups.map((groupRow) =>
    groupRow.map((group): PdfLayoutCell => ({ text: drawableText(group.label), span: group.span, align: "center" })),
  );
  const headerRow = document.columns.map((column: DocumentColumn): PdfLayoutCell => ({
    text: drawableText(column.header),
    span: 1,
    align: columnAlign(column),
  }));
  const totals = document.totals;
  return {
    title: drawableText(document.title),
    page: document.page,
    head: [...groupRows, headerRow],
    body: document.rows.map((row: DocumentRow): PdfLayoutRow => bodyRow(document, row, options)),
    foot: totals === null ? null : labelledCells(document, totals.label, 0, totals.cells, options),
    columnWidths: document.columns.map((column: DocumentColumn): number | null => column.widthHint),
  };
}

/** Lines of text per page of the plain-text fallback. */
const TEXT_LINES_PER_PAGE = 40;
/** Between two cells of a line of the plain-text fallback. */
const TEXT_CELL_SEPARATOR = " | ";

/** A row of cells as one line of text. */
function rowLine(cells: readonly PdfLayoutCell[]): string {
  return cells.map((cell: PdfLayoutCell): string => cell.text.replaceAll("\n", " ")).join(TEXT_CELL_SEPARATOR);
}

/**
 * The layout as plain text pages, for the zero-dependency `buildTextPdf` fallback: the title on every page, the
 * header line at the top of each, then the body and the totals, 40 lines a page.
 */
export function layoutTextPages(layout: PdfTableLayout): { readonly title: string; readonly lines: readonly string[] }[] {
  const header = layout.head.map(rowLine);
  const body = [
    ...layout.body.map((row: PdfLayoutRow): string => rowLine(row.cells)),
    ...(layout.foot === null ? [] : [rowLine(layout.foot)]),
  ];
  const perPage = Math.max(1, TEXT_LINES_PER_PAGE - header.length);
  const pageCount = Math.max(1, Math.ceil(body.length / perPage));
  return Array.from({ length: pageCount }, (_unused: undefined, page: number) => ({
    title: layout.title,
    lines: [...header, ...body.slice(page * perPage, (page + 1) * perPage)],
  }));
}
