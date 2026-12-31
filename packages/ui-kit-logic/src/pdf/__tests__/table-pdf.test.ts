import type { UserOptions } from "jspdf-autotable";
import { describe, expect, it } from "vite-plus/test";

import { tableDocumentToPdfLayout, type PdfTableLayout } from "../../data-grid/export/pdf-layout";
import { createTableDocument, type DocumentCell, type DocumentRow } from "../../data-grid/export/table-document";
import { hasPdfHeader } from "../pdf-file";
import { createTablePdfRenderer, type JsPdfDocument, type JsPdfModules } from "../table-pdf";

/** A text cell. */
function text(value: string): DocumentCell {
  return { value: { kind: "text", text: value }, text: value };
}

/** A layout of `rowCount` rows under a two-level header, with a group, a subtotal and totals. */
function layout(
  rowCount: number,
  options: { readonly repeatHeader?: boolean; readonly title?: string; readonly long?: string } = {},
): PdfTableLayout {
  const rows: DocumentRow[] = [
    { kind: "group", label: "Group North", depth: 0, cells: [] },
    ...Array.from({ length: rowCount }, (_unused: undefined, index: number): DocumentRow => ({
      kind: "data",
      id: String(index),
      depth: 1,
      cells: [text(`Row ${String(index)}`), text(index === 0 ? (options.long ?? "short") : "short"), text(String(index))],
    })),
    { kind: "subtotal", label: "Subtotal North", depth: 0, cells: [text(""), text(""), text("99")] },
  ];
  const { document } = createTableDocument({
    title: options.title ?? "Quarterly report",
    columns: [
      { id: "name", header: "Name", type: "text", widthHint: 12, formulas: false },
      { id: "note", header: "Note", type: "text", widthHint: null, formulas: false },
      { id: "n", header: "Count", type: "number", widthHint: null, formulas: false },
    ],
    headerGroups: [
      [
        { label: "Who", span: 2 },
        { label: "How many", span: 1 },
      ],
    ],
    rows,
    totals: { label: "Grand total", cells: [text(""), text(""), text("1234")] },
    page: { repeatHeader: options.repeatHeader ?? true },
  });
  return tableDocumentToPdfLayout(document, { values: "formatted", formulas: "values" });
}

/** The strings a PDF draws with `Tj`, in order (jsPDF writes its content streams uncompressed). */
function drawnTexts(bytes: Uint8Array): string[] {
  const source = new TextDecoder("windows-1252").decode(bytes);
  return Array.from(source.matchAll(/\((?<text>(?:\\.|[^\\)])*)\) Tj/g), (match) =>
    (match.groups?.["text"] ?? "").replaceAll(/\\(.)/g, "$1"),
  );
}

/** The number of pages of a PDF: its page objects. */
function pageCount(bytes: Uint8Array): number {
  return new TextDecoder("windows-1252").decode(bytes).match(/\/Type \/Page\n/g)?.length ?? 0;
}

describe("createTablePdfRenderer with jsPDF", () => {
  it("draws a real PDF over several pages, repeating the header rows on each", async () => {
    const { bytes, warnings } = await createTablePdfRenderer().render(layout(120));
    expect(hasPdfHeader(bytes)).toBe(true);
    const pages = pageCount(bytes);
    expect(pages).toBeGreaterThan(2);
    const texts = drawnTexts(bytes);
    expect(texts.filter((entry) => entry === "Name")).toHaveLength(pages);
    expect(texts.filter((entry) => entry === "Who")).toHaveLength(pages);
    expect(texts.filter((entry) => entry === "Quarterly report")).toHaveLength(1);
    expect(texts).toContain(`1 / ${String(pages)}`);
    expect(texts).toContain(`${String(pages)} / ${String(pages)}`);
    expect(texts).toContain("Group North");
    expect(texts).toContain("  Row 119");
    expect(texts).toContain("Subtotal North");
    expect(texts.filter((entry) => entry === "Grand total")).toHaveLength(1);
    expect(warnings).toEqual([]);
  });

  it("wraps a long cell over several lines instead of cutting it", async () => {
    const long = "word ".repeat(80).trim();
    const texts = drawnTexts((await createTablePdfRenderer().render(layout(1, { long }))).bytes);
    expect(texts).not.toContain(long);
    const wrapped = texts.filter((entry) => entry.startsWith("word"));
    expect(wrapped.length).toBeGreaterThan(1);
    expect(wrapped.join(" ")).toBe(long);
  });

  it("draws the header on the first page only when asked, with no title when there is none", async () => {
    const { bytes } = await createTablePdfRenderer({ pageLabel: (page: number) => `Page ${String(page)}` }).render(
      layout(120, { repeatHeader: false, title: "" }),
    );
    const texts = drawnTexts(bytes);
    expect(texts.filter((entry) => entry === "Name")).toHaveLength(1);
    expect(texts).not.toContain("Quarterly report");
    expect(texts).toContain("Page 2");
  });

  it("draws characters outside Windows-1252 as ? and says how many", async () => {
    const { bytes, warnings } = await createTablePdfRenderer().render(layout(1, { long: "中文 é € ✓" }));
    expect(drawnTexts(bytes)).toContain("?? é € ?");
    expect(warnings).toEqual([
      expect.objectContaining({ code: "pdf-characters-replaced", message: expect.stringContaining("3 character") }),
    ]);
  });
});

/** A jsPDF stand-in that records what the renderer asks of it. */
function recordingModules(onAutoTable: () => void = (): void => {}): {
  modules: JsPdfModules;
  calls: string[];
  options: UserOptions[];
} {
  const calls: string[] = [];
  const options: UserOptions[] = [];
  const document: JsPdfDocument = {
    addFileToVFS: (fileName: string) => {
      calls.push(`vfs:${fileName}`);
    },
    addFont: (fileName: string, family: string, style: string, weight: string, encoding: string) => {
      calls.push(`font:${fileName}:${family}:${style}:${weight}:${encoding}`);
      return family;
    },
    setFont: (family: string) => {
      calls.push(`setFont:${family}`);
    },
    setFontSize: () => {},
    text: (value: string) => {
      calls.push(`text:${value}`);
    },
    getNumberOfPages: () => 1,
    setPage: () => {},
    output: () => new Uint8Array([37, 80, 68, 70, 45]).buffer,
    internal: { pageSize: { getWidth: () => 595, getHeight: () => 842 } },
  };
  return {
    modules: {
      createDocument: () => document,
      autoTable: (_document: JsPdfDocument, tableOptions: UserOptions) => {
        options.push(tableOptions);
        onAutoTable();
      },
    },
    calls,
    options,
  };
}

describe("createTablePdfRenderer seams", () => {
  it("embeds a TrueType font for scripts outside Windows-1252, and keeps their text", async () => {
    const recording = recordingModules();
    const renderer = createTablePdfRenderer({
      load: () => Promise.resolve(recording.modules),
      font: { family: "Noto", fileName: "noto.ttf", base64: "AAAA" },
    });
    const { warnings } = await renderer.render(layout(1, { long: "中文" }));
    expect(recording.calls.slice(0, 3)).toEqual(["vfs:noto.ttf", "font:noto.ttf:Noto:normal:normal:Identity-H", "setFont:Noto"]);
    const table = recording.options.at(0);
    expect(table?.styles?.font).toBe("Noto");
    expect(table?.headStyles?.fontStyle).toBe("normal");
    expect(JSON.stringify(table?.body)).toContain("中文");
    expect(warnings).toEqual([]);
  });

  it("draws no foot when the table has no totals", async () => {
    const recording = recordingModules();
    await createTablePdfRenderer({ load: () => Promise.resolve(recording.modules) }).render({ ...layout(1), foot: null });
    expect(recording.options.at(0)?.foot).toEqual([]);
    expect(recording.options.at(0)?.headStyles?.fontStyle).toBe("bold");
  });

  it("stops when the export is cancelled before, during or after loading", async () => {
    const before = new AbortController();
    before.abort();
    await expect(createTablePdfRenderer().render(layout(1), before.signal)).rejects.toThrow("cancelled");

    const during = new AbortController();
    const loading = createTablePdfRenderer({
      load: () => {
        during.abort();
        return Promise.resolve(recordingModules().modules);
      },
    });
    await expect(loading.render(layout(1), during.signal)).rejects.toThrow("cancelled");

    const drawing = new AbortController();
    const recording = recordingModules(() => {
      drawing.abort();
    });
    const drawn = createTablePdfRenderer({ load: () => Promise.resolve(recording.modules) });
    await expect(drawn.render(layout(1), drawing.signal)).rejects.toThrow("cancelled");
  });
});
