// The table document: what an export writes, whatever the format. Columns (id, header, type, width hint, whether its
// formulas are written as formulas), header groups above them, rows (data, group headers and subtotals, each with a
// depth), a totals row and the page setup. Every cell keeps both its typed value ("raw") and its text ("formatted"),
// so a writer picks one without going back to the rows. Built once by `createTableDocument`, which enforces the
// invariants: duplicate ids throw (answer 7 of the Phase 0 gate: they would corrupt selection and editing); every
// other inconsistency is repaired and reported as a warning.

import { z } from "zod";

import { EMPTY_VALUE, type ColumnValueType, type DocumentValue } from "./document-value";

/** Something an export or an import repaired, dropped or could not do, reported instead of thrown. */
export interface TransferWarning {
  readonly code: string;
  readonly message: string;
}

/** One cell of a document: its typed value and the text a person reads. */
export interface DocumentCell {
  readonly value: DocumentValue;
  readonly text: string;
}

/** An empty cell. */
export const EMPTY_CELL: DocumentCell = { value: EMPTY_VALUE, text: "" };

/** One column of a document. */
export interface DocumentColumn {
  readonly id: string;
  readonly header: string;
  readonly type: ColumnValueType;
  /** The width a writer should give the column, in characters; `null` lets the writer decide. */
  readonly widthHint: number | null;
  /** Whether the column's formulas are written as formulas (XLSX) when the export keeps formulas. */
  readonly formulas: boolean;
}

/** One cell of a header-group row: a label over `span` adjacent columns (an empty label spans ungrouped columns). */
export interface HeaderGroupCell {
  readonly label: string;
  readonly span: number;
}

/** A row of data, with the id the grid knows it by. */
export interface DataDocumentRow {
  readonly kind: "data";
  readonly id: string;
  readonly depth: number;
  readonly cells: readonly DocumentCell[];
}

/** The header of a group: its label, and its aggregates when the export carries them. */
export interface GroupDocumentRow {
  readonly kind: "group";
  readonly depth: number;
  readonly label: string;
  readonly cells: readonly DocumentCell[];
}

/** The subtotal of a group, below its rows. */
export interface SubtotalDocumentRow {
  readonly kind: "subtotal";
  readonly depth: number;
  readonly label: string;
  readonly cells: readonly DocumentCell[];
}

/** One row of a document. */
export type DocumentRow = DataDocumentRow | GroupDocumentRow | SubtotalDocumentRow;

/** The totals row at the end of a document. */
export interface DocumentTotals {
  readonly label: string;
  readonly cells: readonly DocumentCell[];
}

/** The page setup a paged writer (PDF) follows. Sizes are in PDF points (1/72 inch). */
export const PageSetupSchema = z.object({
  orientation: z.enum(["portrait", "landscape"]).default("portrait"),
  size: z.enum(["a4", "a3", "letter", "legal"]).default("a4"),
  marginPt: z.number().min(0).max(144).default(40),
  fontSizePt: z.number().min(5).max(24).default(9),
  /** Repeat the header rows at the top of every page. */
  repeatHeader: z.boolean().default(true),
});

/** The page setup a paged writer follows. */
export type PageSetup = z.output<typeof PageSetupSchema>;

/** The page setup with every default. */
export const DEFAULT_PAGE_SETUP: PageSetup = PageSetupSchema.parse({});

/** The page setup a consumer may give: any field left out takes its default. */
export type PageSetupInput = z.input<typeof PageSetupSchema>;

/** The exported table, ready for any writer. */
export interface TableDocument {
  readonly title: string;
  readonly columns: readonly DocumentColumn[];
  readonly headerGroups: readonly (readonly HeaderGroupCell[])[];
  readonly rows: readonly DocumentRow[];
  readonly totals: DocumentTotals | null;
  readonly page: PageSetup;
}

/** What `createTableDocument` takes: a document whose rows and groups may still be inconsistent. */
export interface TableDocumentInput {
  readonly title: string;
  readonly columns: readonly DocumentColumn[];
  readonly headerGroups?: readonly (readonly HeaderGroupCell[])[];
  readonly rows: readonly DocumentRow[];
  readonly totals?: DocumentTotals | null;
  readonly page?: PageSetupInput;
}

/** A document and what was repaired to build it. */
export interface CreatedTableDocument {
  readonly document: TableDocument;
  readonly warnings: readonly TransferWarning[];
}

/** Thrown when two columns or two data rows share an id: the one configuration error that is not repaired. */
export class DuplicateIdError extends Error {
  public readonly kind: "column" | "row";
  public readonly id: string;

  /** An error naming the kind of thing and the id that repeats. */
  public constructor(kind: "column" | "row", id: string) {
    super(`Two ${kind}s share the id "${id}". Ids must be unique.`);
    this.name = "DuplicateIdError";
    this.kind = kind;
    this.id = id;
  }
}

/** The deepest a document's groups may nest (spec §10: bounded recursion and sizes). */
export const MAX_GROUP_DEPTH = 32;

/** Throws {@link DuplicateIdError} at the first id that repeats. */
function assertUniqueIds(kind: "column" | "row", ids: Iterable<string>): void {
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) {
      throw new DuplicateIdError(kind, id);
    }
    seen.add(id);
  }
}

/** `cells` with exactly `count` entries: missing cells are empty, extra cells are dropped. */
function fitCells(cells: readonly DocumentCell[], count: number): readonly DocumentCell[] {
  return Array.from({ length: count }, (_unused: undefined, index: number): DocumentCell => cells.at(index) ?? EMPTY_CELL);
}

/** `depth` as a whole number between 0 and {@link MAX_GROUP_DEPTH}. */
function clampDepth(depth: number): number {
  return Math.min(MAX_GROUP_DEPTH, Math.max(0, Math.trunc(Number.isFinite(depth) ? depth : 0)));
}

/** A row with its cells fitted to the columns and its depth clamped. */
function fitRow(row: DocumentRow, count: number): DocumentRow {
  const cells = fitCells(row.cells, count);
  const depth = clampDepth(row.depth);
  switch (row.kind) {
    case "data": {
      return { kind: "data", id: row.id, depth, cells };
    }
    case "group": {
      return { kind: "group", label: row.label, depth, cells };
    }
    case "subtotal": {
      return { kind: "subtotal", label: row.label, depth, cells };
    }
  }
}

/** Whether a header-group row spans exactly the columns, with whole positive spans. */
function spansColumns(groupRow: readonly HeaderGroupCell[], count: number): boolean {
  const valid = groupRow.every((cell: HeaderGroupCell): boolean => Number.isInteger(cell.span) && cell.span > 0);
  const total = groupRow.reduce((sum: number, cell: HeaderGroupCell): number => sum + cell.span, 0);
  return valid && total === count;
}

/** A column with a usable width hint: a positive number of characters, or `null`. */
function fitColumn(column: DocumentColumn): DocumentColumn {
  const width = column.widthHint;
  return width !== null && Number.isFinite(width) && width > 0 ? column : { ...column, widthHint: null };
}

/**
 * Builds a document, enforcing its invariants: unique column ids and data-row ids (else {@link DuplicateIdError}),
 * cells fitted to the columns, depths clamped, header-group rows that do not span the columns dropped, and the page
 * setup parsed with its defaults. Everything repaired is listed in `warnings`.
 *
 * **Design:** factory of an immutable value object.
 */
export function createTableDocument(input: TableDocumentInput): CreatedTableDocument {
  assertUniqueIds(
    "column",
    input.columns.map((column: DocumentColumn): string => column.id),
  );
  assertUniqueIds(
    "row",
    input.rows.flatMap((row: DocumentRow): string[] => (row.kind === "data" ? [row.id] : [])),
  );

  const warnings: TransferWarning[] = [];
  const count = input.columns.length;
  const ragged = input.rows.filter((row: DocumentRow): boolean => row.cells.length !== count).length;
  if (ragged > 0) {
    warnings.push({
      code: "cells-fitted",
      message: `${String(ragged)} row(s) had a different number of cells than columns; missing cells are empty.`,
    });
  }
  const headerGroups = (input.headerGroups ?? []).filter((groupRow: readonly HeaderGroupCell[]): boolean =>
    spansColumns(groupRow, count),
  );
  if (headerGroups.length !== (input.headerGroups ?? []).length) {
    warnings.push({
      code: "header-group-dropped",
      message: "A header-group row did not span exactly the exported columns, so it was left out.",
    });
  }
  const totals = input.totals ?? null;
  const page = PageSetupSchema.safeParse(input.page ?? {});
  if (!page.success) {
    warnings.push({ code: "page-setup-invalid", message: "The page setup was out of range, so the defaults were used." });
  }

  return {
    document: {
      title: input.title,
      columns: input.columns.map(fitColumn),
      headerGroups,
      rows: input.rows.map((row: DocumentRow): DocumentRow => fitRow(row, count)),
      totals: totals === null ? null : { label: totals.label, cells: fitCells(totals.cells, count) },
      page: page.success ? page.data : DEFAULT_PAGE_SETUP,
    },
    warnings,
  };
}

/** The value a cell gives a writer: its typed value, or its text as a text value when the export is "formatted". */
export function cellForExport(cell: DocumentCell, values: "raw" | "formatted"): DocumentValue {
  if (values === "raw") {
    return cell.value;
  }
  return cell.text.length === 0 ? EMPTY_VALUE : { kind: "text", text: cell.text };
}
