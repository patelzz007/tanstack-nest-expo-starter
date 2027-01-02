// The PDF writer of an export, with jsPDF and jspdf-autotable, laid out as the kit's PDF: the title, the headings on
// every page, rows kept whole across page breaks, numbers and instants to the right, and page numbers. The built-in
// font draws Windows-1252 only, so any other character is drawn as `?`, as the kit's does without a font of its own.
import { jsPDF } from "jspdf";
import { autoTable, type CellDef } from "jspdf-autotable";

import type { DatasetExportColumn, DatasetExportSheet, DatasetFileContent } from "../../application/ports/showcase-datasets.js";

/** The page: A4, portrait for a few columns and landscape for more, with the kit's margin and type sizes. */
const MARGIN_PT = 40;
const FONT_SIZE_PT = 9;
const TITLE_FONT_SIZE_PT = 13;
const TITLE_GAP_PT = 8;
const PORTRAIT_COLUMNS = 6;
/** The fill of the headings (RGB), as the kit's. */
const HEAD_FILL: [number, number, number] = [55, 65, 81];
/** The Windows-1252 characters above Latin-1's printable range that the built-in font draws. */
const WINDOWS_1252_EXTRA = new Set(Array.from("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ"));
/** The printable ASCII and Latin-1 ranges, which Windows-1252 shares. */
const PRINTABLE = /^[\n\u0020-\u007E\u00A0-\u00FF]$/u;

/** Text the built-in font draws: tabs as spaces, other characters outside Windows-1252 as `?`. */
export function drawableText(text: string): string {
  return Array.from(text.replaceAll("\t", " ").replaceAll("\r\n", "\n").replaceAll("\r", "\n"), (character: string): string =>
    PRINTABLE.test(character) || WINDOWS_1252_EXTRA.has(character) ? character : "?",
  ).join("");
}

/** Numbers and instants align right; everything else left. */
function alignOf(column: DatasetExportColumn): "left" | "right" {
  return column.kind === "number" || column.kind === "instant" ? "right" : "left";
}

/** A sheet as the bytes of a PDF. */
export function pdfFile(sheet: DatasetExportSheet, title: string): DatasetFileContent {
  const orientation = sheet.columns.length > PORTRAIT_COLUMNS ? "landscape" : "portrait";
  const document = new jsPDF({ orientation, unit: "pt", format: "a4" });
  document.setFontSize(TITLE_FONT_SIZE_PT);
  document.text(drawableText(title), MARGIN_PT, MARGIN_PT + TITLE_FONT_SIZE_PT);
  const body: CellDef[][] = [];
  for (const row of sheet.rows) {
    body.push(
      sheet.columns.map((column: DatasetExportColumn, index: number): CellDef => ({
        content: drawableText(row.at(index)?.text ?? ""),
        styles: { halign: alignOf(column) },
      })),
    );
  }
  autoTable(document, {
    startY: MARGIN_PT + TITLE_FONT_SIZE_PT + TITLE_GAP_PT,
    margin: MARGIN_PT,
    theme: "grid",
    showHead: "everyPage",
    rowPageBreak: "avoid",
    styles: { overflow: "linebreak", fontSize: FONT_SIZE_PT },
    headStyles: { fontStyle: "bold", fillColor: HEAD_FILL },
    head: [
      sheet.columns.map((column: DatasetExportColumn): CellDef => ({
        content: drawableText(column.header),
        styles: { halign: alignOf(column) },
      })),
    ],
    body,
  });
  const pageCount = document.getNumberOfPages();
  const width = document.internal.pageSize.getWidth();
  const height = document.internal.pageSize.getHeight();
  document.setFontSize(FONT_SIZE_PT - 1);
  for (let page = 1; page <= pageCount; page += 1) {
    document.setPage(page);
    document.text(`${String(page)} / ${String(pageCount)}`, width - MARGIN_PT, height - MARGIN_PT / 2, { align: "right" });
  }
  return { kind: "bytes", bytes: new Uint8Array(document.output("arraybuffer")) };
}
