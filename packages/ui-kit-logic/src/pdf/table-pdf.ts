/**
 * The table PDF renderer: the `PdfRenderer` adapter that draws a data grid's PDF layout with jsPDF and
 * jspdf-autotable. Both are loaded with a dynamic `import()` the first time a PDF is made (Phase 0 answer 6).
 *
 * It is its own entry, `@repo/ui-kit-logic/table-pdf`, and not in the package root: jsPDF's module imports its
 * optional renderers, which are never installed (ADR-0042), so a bundler that reaches it must leave them out. The web
 * apps' builds do; Metro cannot, and the phone keeps its HTML export (answer 19), so the phone never reaches this file. Repeated header rows, wrapped cells, page breaks that keep
 * a row whole, group and subtotal rows, the totals on the last page, a title and page numbers.
 *
 * Text: jsPDF's built-in fonts (Helvetica) encode Windows-1252 only, so any other character is drawn as `?` and a
 * warning says how many. A consumer that needs other scripts passes a TrueType font (`font`), which is embedded with
 * the Identity-H encoding. The zero-dependency `buildTextPdf` stays as the fallback when this renderer cannot run.
 */

import type { CellDef, Styles, UserOptions } from "jspdf-autotable";

import type { PdfLayoutCell, PdfLayoutRow, PdfTableLayout } from "../data-grid/export/pdf-layout";
import type { TransferWarning } from "../data-grid/export/table-document";
import type { PdfRenderer, WrittenBytes } from "../data-grid/ports/export-ports";

/** The part of a jsPDF document the renderer uses. */
export interface JsPdfDocument {
  addFileToVFS(fileName: string, base64: string): void;
  addFont(fileName: string, family: string, style: string, weight: string, encoding: "Identity-H"): string;
  setFont(family: string, style?: string): void;
  setFontSize(size: number): void;
  text(text: string, x: number, y: number, options?: { align?: "left" | "right" | "center" }): void;
  getNumberOfPages(): number;
  setPage(page: number): void;
  output(type: "arraybuffer"): ArrayBuffer;
  readonly internal: { readonly pageSize: { getWidth(): number; getHeight(): number } };
}

/** What the renderer needs from jsPDF and jspdf-autotable: a document factory and the table plugin. */
export interface JsPdfModules {
  readonly createDocument: (options: { orientation: "portrait" | "landscape"; unit: "pt"; format: string }) => JsPdfDocument;
  readonly autoTable: (document: JsPdfDocument, options: UserOptions) => void;
}

/** A TrueType font to embed, for text outside Windows-1252 (Arabic, Chinese, Tamil…). */
export interface PdfFontFile {
  /** The family name the PDF uses. */
  readonly family: string;
  /** The file name inside jsPDF's virtual file system, ending in `.ttf`. */
  readonly fileName: string;
  /** The font file, Base64-encoded. */
  readonly base64: string;
}

/** How the renderer is built. */
export interface TablePdfRendererOptions {
  /** Loads jsPDF and jspdf-autotable; a dynamic `import()` of both by default. */
  readonly load?: () => Promise<JsPdfModules>;
  readonly font?: PdfFontFile;
  /** The text of a page number; `1 / 3` by default. */
  readonly pageLabel?: (page: number, pageCount: number) => string;
}

/**
 * Loads jsPDF and jspdf-autotable on demand, wrapped in the renderer's own narrow interface.
 *
 * **Design:** anti-corruption layer: the rest of the code never sees jsPDF's types.
 */
export async function loadJsPdf(): Promise<JsPdfModules> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  return {
    createDocument: (options): JsPdfDocument => new jsPDF(options),
    autoTable: (document: JsPdfDocument, options: UserOptions): void => {
      autoTable(document, options);
    },
  };
}

/** The Windows-1252 characters above Latin-1's printable range that the built-in fonts draw (0x80–0x9F). */
const WINDOWS_1252_EXTRA = new Set(Array.from("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ"));
/** The printable ASCII range… */
const FIRST_ASCII = 0x20;
const LAST_ASCII = 0x7e;
/** …and the printable Latin-1 range, which Windows-1252 shares. */
const FIRST_LATIN1 = 0xa0;
const LAST_LATIN1 = 0xff;

/** Whether the built-in fonts can draw a character. */
function isWindows1252(character: string): boolean {
  const codePoint = Number(character.codePointAt(0));
  return (
    character === "\n" ||
    (codePoint >= FIRST_ASCII && codePoint <= LAST_ASCII) ||
    (codePoint >= FIRST_LATIN1 && codePoint <= LAST_LATIN1) ||
    WINDOWS_1252_EXTRA.has(character)
  );
}

/** Text the built-in fonts can draw, and how many characters had to become `?`. */
function encodeForBuiltInFont(text: string, tally: { replaced: number }): string {
  return Array.from(text, (character: string): string => {
    if (isWindows1252(character)) {
      return character;
    }
    tally.replaced += 1;
    return "?";
  }).join("");
}

/** Grey fill of a group row (RGB). */
const GROUP_FILL: [number, number, number] = [235, 235, 235];
/** Fill of the header rows (RGB). */
const HEAD_FILL: [number, number, number] = [55, 65, 81];
/** Points per character of a width hint, as a share of the font size (an average glyph is about half an em). */
const POINTS_PER_CHARACTER_EM = 0.55;
/** How much bigger the title is than the body text. */
const TITLE_FONT_STEP_PT = 4;
/** The gap between the title and the table. */
const TITLE_GAP_PT = 8;

/** One layout cell as an autotable cell. */
function cellDef(cell: PdfLayoutCell, encode: (text: string) => string, styles: Partial<Styles> = {}): CellDef {
  return { content: encode(cell.text), colSpan: cell.span, styles: { halign: cell.align, ...styles } };
}

/** One body row as autotable cells, styled by its kind. */
function bodyRow(row: PdfLayoutRow, encode: (text: string) => string, fontStyle: "bold" | "normal"): CellDef[] {
  const styles: Partial<Styles> =
    row.style === "group" ? { fontStyle, fillColor: GROUP_FILL } : row.style === "subtotal" ? { fontStyle } : {};
  return row.cells.map((cell: PdfLayoutCell): CellDef => cellDef(cell, encode, styles));
}

/** The column styles of the width hints. */
function columnStyles(layout: PdfTableLayout): Record<string, Partial<Styles>> {
  return Object.fromEntries(
    layout.columnWidths.flatMap((width: number | null, index: number): [string, Partial<Styles>][] =>
      width === null ? [] : [[String(index), { minCellWidth: width * layout.page.fontSizePt * POINTS_PER_CHARACTER_EM }]],
    ),
  );
}

/** Throws when the signal has fired, so a cancelled PDF stops between steps. */
function throwIfAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted === true) {
    throw new Error("The PDF was cancelled.");
  }
}

/** The default page label: `page / count`. */
function defaultPageLabel(page: number, pageCount: number): string {
  return `${String(page)} / ${String(pageCount)}`;
}

/**
 * The table PDF renderer.
 *
 * **How to use:** `pdfExportWriter(createTablePdfRenderer())`, or `createTablePdfRenderer({ font })` for scripts
 * outside Windows-1252.
 * **Design:** adapter of the `PdfRenderer` port; jsPDF is loaded lazily through `load`.
 */
export function createTablePdfRenderer(options: TablePdfRendererOptions = {}): PdfRenderer {
  const load = options.load ?? loadJsPdf;
  const pageLabel = options.pageLabel ?? defaultPageLabel;
  return {
    render: async (layout: PdfTableLayout, signal?: AbortSignal): Promise<WrittenBytes> => {
      throwIfAborted(signal);
      const modules = await load();
      throwIfAborted(signal);
      const { page } = layout;
      const document = modules.createDocument({ orientation: page.orientation, unit: "pt", format: page.size });
      const font = options.font;
      const tally = { replaced: 0 };
      const encode =
        font === undefined ? (text: string): string => encodeForBuiltInFont(text, tally) : (text: string): string => text;
      if (font !== undefined) {
        document.addFileToVFS(font.fileName, font.base64);
        document.addFont(font.fileName, font.family, "normal", "normal", "Identity-H");
        document.setFont(font.family, "normal");
      }
      // A custom font is registered in one style only, so emphasis stays normal rather than falling back to Helvetica.
      const emphasis = font === undefined ? "bold" : "normal";
      let startY = page.marginPt;
      if (layout.title.length > 0) {
        const titleSize = page.fontSizePt + TITLE_FONT_STEP_PT;
        document.setFontSize(titleSize);
        document.text(encode(layout.title), page.marginPt, page.marginPt + titleSize);
        startY = page.marginPt + titleSize + TITLE_GAP_PT;
      }
      modules.autoTable(document, {
        startY,
        margin: page.marginPt,
        theme: "grid",
        showHead: page.repeatHeader ? "everyPage" : "firstPage",
        showFoot: "lastPage",
        rowPageBreak: "avoid",
        styles: { overflow: "linebreak", fontSize: page.fontSizePt, ...(font === undefined ? {} : { font: font.family }) },
        headStyles: { fontStyle: emphasis, fillColor: HEAD_FILL },
        footStyles: { fontStyle: emphasis },
        columnStyles: columnStyles(layout),
        head: layout.head.map((row) => row.map((cell: PdfLayoutCell): CellDef => cellDef(cell, encode))),
        body: layout.body.map((row: PdfLayoutRow): CellDef[] => bodyRow(row, encode, emphasis)),
        foot: layout.foot === null ? [] : [layout.foot.map((cell: PdfLayoutCell): CellDef => cellDef(cell, encode))],
      });
      const pageCount = document.getNumberOfPages();
      const width = document.internal.pageSize.getWidth();
      const height = document.internal.pageSize.getHeight();
      document.setFontSize(Math.max(1, page.fontSizePt - 1));
      for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
        document.setPage(pageNumber);
        document.text(encode(pageLabel(pageNumber, pageCount)), width - page.marginPt, height - page.marginPt / 2, {
          align: "right",
        });
      }
      throwIfAborted(signal);
      const warnings: TransferWarning[] =
        tally.replaced === 0
          ? []
          : [
              {
                code: "pdf-characters-replaced",
                message: `${String(tally.replaced)} character(s) outside Windows-1252 were drawn as "?". Pass a TrueType font to draw them.`,
              },
            ];
      return { bytes: new Uint8Array(document.output("arraybuffer")), warnings };
    },
  };
}
