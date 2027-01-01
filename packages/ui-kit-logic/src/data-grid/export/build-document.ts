// Building the table document from what the grid shows: the consumer's column definitions, the column scope
// (visible, or every permitted column), an optional custom mapping, and the content — flat rows, a generic group tree
// (grouped export) or a pivot matrix (pivot export; the pivot domain itself is another module's). Only columns the
// consumer permits are exported: a hidden column goes out only when it is explicitly marked `exportable` (spec §10:
// hidden columns are not data protection, so they must not leak by default).

import { z } from "zod";

import { assertUniqueGridColumnIds } from "../ids/grid-ids";
import { defaultValueText, toDocumentValue, type CellInput, type ColumnValueType, type DocumentValue } from "./document-value";
import {
  createTableDocument,
  MAX_GROUP_DEPTH,
  type DocumentCell,
  type DocumentColumn,
  type DocumentRow,
  type DocumentTotals,
  type HeaderGroupCell,
  type PageSetupInput,
  type TableDocument,
  type TransferWarning,
} from "./table-document";

/** One column a consumer offers for export. */
export interface ExportColumnDefinition<TRow> {
  readonly id: string;
  readonly header: string;
  /** The value type; `text` when left out. */
  readonly type?: ColumnValueType;
  /** The raw value of the column in a row. A `date` column reads epoch milliseconds. */
  readonly value: (row: TRow) => CellInput;
  /** The text a person reads (the viewer's locale and time zone); `row` is `null` for aggregates and totals. */
  readonly format?: (value: DocumentValue, row: TRow | null) => string;
  /** Whether the column is shown; `true` when left out. */
  readonly visible?: boolean;
  /** Whether the column may be exported; when left out, a column may be exported only while it is visible. */
  readonly exportable?: boolean;
  /** A width hint in characters. */
  readonly widthHint?: number;
  /** Whether the column holds formulas the export may write as formulas. */
  readonly formulas?: boolean;
  /** The header groups above the column, outermost first. */
  readonly headerGroup?: readonly string[];
}

/** Which columns go out: the visible ones, or every column the consumer permits. */
export const ColumnScopeSchema = z.enum(["visible", "all-permitted"]);

/** Which columns go out. */
export type ColumnScope = z.output<typeof ColumnScopeSchema>;

/** One entry of a custom export mapping: an exported column, in this order, optionally renamed or re-read. */
export interface ExportMappingEntry<TRow> {
  readonly columnId: string;
  readonly header?: string;
  readonly type?: ColumnValueType;
  readonly value?: (row: TRow) => CellInput;
}

/** A node of a grouped export: a row, or a group of nodes with its aggregates. */
export type ExportTreeNode<TRow> =
  | { readonly kind: "row"; readonly row: TRow }
  | {
      readonly kind: "group";
      readonly label: string;
      readonly children: readonly ExportTreeNode<TRow>[];
      /** The group's aggregates by column id. */
      readonly aggregates?: ReadonlyMap<string, CellInput>;
      /** Where the aggregates go: on the group's header row, or on a subtotal row below it (the default). */
      readonly aggregatesAt?: "header" | "subtotal";
    };

/**
 * One record of an outline: the record, and how deep it sits under the records it belongs to (0 at the top), as a
 * tree of records shows it (a product's variants under the product). Each is a data row of its own, with its own id.
 */
export interface ExportOutlineRow<TRow> {
  readonly row: TRow;
  readonly depth: number;
}

/**
 * What an export contains: flat rows, a group tree (group headers over the records), or an outline (records under
 * records, each at its depth: the spreadsheet's outline level, the PDF's indent, the JSON's `depth`).
 */
export type ExportContent<TRow> =
  | { readonly kind: "rows"; readonly rows: readonly TRow[] }
  | { readonly kind: "tree"; readonly nodes: readonly ExportTreeNode<TRow>[] }
  | { readonly kind: "outline"; readonly rows: readonly ExportOutlineRow<TRow>[] };

/** The totals row of an export, by column id. */
export interface ExportTotalsInput {
  readonly label: string;
  readonly values: ReadonlyMap<string, CellInput>;
}

/** What `buildTableDocument` takes. */
export interface BuildTableDocumentRequest<TRow> {
  readonly title: string;
  readonly columns: readonly ExportColumnDefinition<TRow>[];
  readonly scope: ColumnScope;
  readonly mapping?: readonly ExportMappingEntry<TRow>[];
  readonly content: ExportContent<TRow>;
  /** The id the grid knows a row by. */
  readonly rowId: (row: TRow) => string;
  readonly totals?: ExportTotalsInput;
  readonly page?: PageSetupInput;
}

/** Why a document could not be built. */
export interface TransferError {
  readonly code: string;
  readonly message: string;
}

/** A built document, or why it could not be built. */
export type BuildDocumentResult =
  | { readonly ok: true; readonly document: TableDocument; readonly warnings: readonly TransferWarning[] }
  | { readonly ok: false; readonly error: TransferError };

/** A column ready to read rows: the document's column, its reader and its formatter. */
interface ResolvedColumn<TRow> {
  readonly column: DocumentColumn;
  readonly read: (row: TRow) => CellInput;
  readonly format: (value: DocumentValue, row: TRow | null) => string;
}

/** Whether the consumer permits a column to be exported. */
export function isColumnPermitted<TRow>(definition: ExportColumnDefinition<TRow>): boolean {
  return definition.exportable ?? definition.visible ?? true;
}

/** Whether a column is in `scope`: permitted, and visible unless the scope is every permitted column. */
function inScope<TRow>(definition: ExportColumnDefinition<TRow>, scope: ColumnScope): boolean {
  return isColumnPermitted(definition) && (scope === "all-permitted" || (definition.visible ?? true));
}

/** A definition as a resolved column, with a mapping entry's overrides applied. */
function resolveColumn<TRow>(
  definition: ExportColumnDefinition<TRow>,
  entry: ExportMappingEntry<TRow> | null,
): ResolvedColumn<TRow> {
  return {
    column: {
      id: definition.id,
      header: entry?.header ?? definition.header,
      type: entry?.type ?? definition.type ?? "text",
      widthHint: definition.widthHint ?? null,
      formulas: definition.formulas ?? false,
    },
    read: entry?.value ?? definition.value,
    format: definition.format ?? ((value: DocumentValue): string => defaultValueText(value)),
  };
}

/** The columns that go out, in order, and the warnings about mapping entries that could not be honoured. */
function resolveColumns<TRow>(request: BuildTableDocumentRequest<TRow>): {
  readonly columns: readonly ResolvedColumn<TRow>[];
  readonly warnings: readonly TransferWarning[];
} {
  const scoped = request.columns.filter((definition: ExportColumnDefinition<TRow>): boolean =>
    inScope(definition, request.scope),
  );
  if (request.mapping === undefined) {
    return { columns: scoped.map((definition) => resolveColumn(definition, null)), warnings: [] };
  }
  const byId = new Map(scoped.map((definition): [string, ExportColumnDefinition<TRow>] => [definition.id, definition]));
  const columns: ResolvedColumn<TRow>[] = [];
  const skipped: string[] = [];
  for (const entry of request.mapping) {
    const definition = byId.get(entry.columnId);
    if (definition === undefined) {
      skipped.push(entry.columnId);
    } else {
      columns.push(resolveColumn(definition, entry));
    }
  }
  const warnings: TransferWarning[] =
    skipped.length === 0
      ? []
      : [
          {
            code: "mapping-column-skipped",
            message: `The mapping named ${String(skipped.length)} column(s) that are unknown, hidden or not permitted; they were left out.`,
          },
        ];
  return { columns, warnings };
}

/** The header-group rows above `columns`: adjacent columns with the same group path merge. */
export function headerGroupRows(paths: readonly (readonly string[])[]): readonly (readonly HeaderGroupCell[])[] {
  const levels = Math.max(0, ...paths.map((path: readonly string[]): number => path.length));
  return Array.from({ length: levels }, (_unused: undefined, level: number): readonly HeaderGroupCell[] => {
    const cells: { label: string; span: number; key: string }[] = [];
    for (const path of paths) {
      const key = JSON.stringify(path.slice(0, level + 1));
      const last = cells.at(-1);
      if (last !== undefined && last.key === key) {
        last.span += 1;
      } else {
        cells.push({ label: path.at(level) ?? "", span: 1, key });
      }
    }
    return cells.map(({ label, span }): HeaderGroupCell => ({ label, span }));
  });
}

/** One cell of a row. */
function rowCell<TRow>(column: ResolvedColumn<TRow>, row: TRow): DocumentCell {
  const value = toDocumentValue(column.read(row), column.column.type);
  return { value, text: column.format(value, row) };
}

/** The cells of aggregates or totals, by column id; columns without one are empty. */
function aggregateCells<TRow>(
  columns: readonly ResolvedColumn<TRow>[],
  values: ReadonlyMap<string, CellInput>,
): readonly DocumentCell[] {
  return columns.map((column: ResolvedColumn<TRow>): DocumentCell => {
    const value = toDocumentValue(values.get(column.column.id), column.column.type);
    return { value, text: column.format(value, null) };
  });
}

/** A step of the tree walk: visit a node, or close a group (write its subtotal). */
type TreeStep<TRow> =
  | { readonly kind: "visit"; readonly node: ExportTreeNode<TRow>; readonly depth: number }
  | {
      readonly kind: "close";
      readonly label: string;
      readonly aggregates: ReadonlyMap<string, CellInput>;
      readonly depth: number;
    };

/** The document rows of a group tree, walked with an explicit stack (no recursion), or `null` when it nests too deep. */
function treeRows<TRow>(
  nodes: readonly ExportTreeNode<TRow>[],
  columns: readonly ResolvedColumn<TRow>[],
  rowId: (row: TRow) => string,
): DocumentRow[] | null {
  const rows: DocumentRow[] = [];
  // Copied, then reversed in place: Hermes has no `toReversed`.
  const stack: TreeStep<TRow>[] = nodes.map((node): TreeStep<TRow> => ({ kind: "visit", node, depth: 0 }));
  stack.reverse();
  for (let step = stack.pop(); step !== undefined; step = stack.pop()) {
    if (step.kind === "close") {
      rows.push({ kind: "subtotal", label: step.label, depth: step.depth, cells: aggregateCells(columns, step.aggregates) });
      continue;
    }
    const { node, depth } = step;
    if (node.kind === "row") {
      rows.push({ kind: "data", id: rowId(node.row), depth, cells: columns.map((column) => rowCell(column, node.row)) });
      continue;
    }
    if (depth >= MAX_GROUP_DEPTH) {
      return null;
    }
    const aggregates = node.aggregates ?? new Map<string, CellInput>();
    const onHeader = node.aggregates !== undefined && node.aggregatesAt === "header";
    rows.push({
      kind: "group",
      label: node.label,
      depth,
      cells: onHeader ? aggregateCells(columns, aggregates) : [],
    });
    if (node.aggregates !== undefined && !onHeader) {
      stack.push({ kind: "close", label: node.label, aggregates, depth });
    }
    const children = [...node.children];
    children.reverse();
    for (const child of children) {
      stack.push({ kind: "visit", node: child, depth: depth + 1 });
    }
  }
  return rows;
}

/** The document rows of an export's content, or `null` when its group tree nests too deep. */
function contentRows<TRow>(
  content: ExportContent<TRow>,
  columns: readonly ResolvedColumn<TRow>[],
  rowId: (row: TRow) => string,
): DocumentRow[] | null {
  /** A record as a data row at `depth`. */
  const dataRow = (row: TRow, depth: number): DocumentRow => ({
    kind: "data",
    id: rowId(row),
    depth,
    cells: columns.map((column) => rowCell(column, row)),
  });
  switch (content.kind) {
    case "rows": {
      return content.rows.map((row: TRow): DocumentRow => dataRow(row, 0));
    }
    case "outline": {
      return content.rows.map((entry: ExportOutlineRow<TRow>): DocumentRow => dataRow(entry.row, entry.depth));
    }
    case "tree": {
      return treeRows(content.nodes, columns, rowId);
    }
  }
}

/** Throws, through Phase 1's check, when two column definitions share an id, exported or not. */
function assertUniqueColumnIds<TRow>(columns: readonly ExportColumnDefinition<TRow>[]): void {
  assertUniqueGridColumnIds(columns.map((column: ExportColumnDefinition<TRow>): string => column.id));
}

/**
 * The document of an export: the scoped (and mapped) columns, the rows or the flattened group tree, the totals and
 * the page setup. Errors are values (`no-columns`, `tree-too-deep`); duplicate column or row ids throw.
 *
 * **How to use:** `buildTableDocument({ title, columns, scope: "visible", content: { kind: "rows", rows }, rowId })`.
 * **Design:** pure function; the consumer's readers and formatters are its only callbacks.
 */
export function buildTableDocument<TRow>(request: BuildTableDocumentRequest<TRow>): BuildDocumentResult {
  assertUniqueColumnIds(request.columns);
  const { columns, warnings } = resolveColumns(request);
  if (columns.length === 0) {
    return { ok: false, error: { code: "no-columns", message: "No column may be exported with this scope." } };
  }
  const rows = contentRows(request.content, columns, request.rowId);
  if (rows === null) {
    return {
      ok: false,
      error: { code: "tree-too-deep", message: `Groups nest deeper than ${String(MAX_GROUP_DEPTH)} levels.` },
    };
  }
  const totals: DocumentTotals | null =
    request.totals === undefined ? null : { label: request.totals.label, cells: aggregateCells(columns, request.totals.values) };
  const created = createTableDocument({
    title: request.title,
    columns: columns.map((column: ResolvedColumn<TRow>): DocumentColumn => column.column),
    headerGroups: headerGroupRows(
      columns.map((column: ResolvedColumn<TRow>): readonly string[] => {
        const definition = request.columns.find((candidate) => candidate.id === column.column.id);
        return definition?.headerGroup ?? [];
      }),
    ),
    rows,
    totals,
    page: request.page,
  });
  return { ok: true, document: created.document, warnings: [...warnings, ...created.warnings] };
}

/** One row of a pivot matrix: its row labels (one per row dimension) and one value per value column. */
export interface PivotExportRow {
  readonly kind: "data" | "subtotal";
  readonly id: string;
  readonly labels: readonly string[];
  readonly values: readonly CellInput[];
  readonly depth?: number;
}

/** A pivot result as a matrix: the generic shape a pivot export takes, whoever computed it. */
export interface PivotExportMatrix {
  readonly title: string;
  /** The headers of the row-label columns, one per row dimension. */
  readonly rowHeaders: readonly string[];
  /** The value columns: an id, and the header path (outer column dimensions first, the header itself last). */
  readonly columns: readonly { readonly id: string; readonly path: readonly string[] }[];
  readonly valueType: ColumnValueType;
  readonly rows: readonly PivotExportRow[];
  readonly totals?: { readonly label: string; readonly values: readonly CellInput[] };
  /** The text of a value (the viewer's locale); the default text when left out. */
  readonly format?: (value: DocumentValue) => string;
  readonly page?: PageSetupInput;
}

/** The id of the `index`-th row-label column of a pivot document. */
function pivotLabelColumnId(index: number): string {
  return `pivot-row-${String(index + 1)}`;
}

/**
 * The document of a pivot export: one text column per row dimension, then the value columns under their header
 * groups (every level of the column path but the last). Subtotal rows keep their kind; the totals row is the grand
 * total. Duplicate ids throw.
 *
 * **Design:** pure function over a generic matrix, so it does not depend on how the pivot was computed.
 */
export function buildPivotDocument(matrix: PivotExportMatrix): BuildDocumentResult {
  const format = matrix.format ?? defaultValueText;
  const valueCell = (input: CellInput): DocumentCell => {
    const value = toDocumentValue(input, matrix.valueType);
    return { value, text: format(value) };
  };
  const labelCells = (labels: readonly string[]): DocumentCell[] =>
    matrix.rowHeaders.map((_header: string, index: number): DocumentCell => {
      const text = labels.at(index) ?? "";
      return { value: text.length === 0 ? { kind: "empty" } : { kind: "text", text }, text };
    });
  const columns: DocumentColumn[] = [
    ...matrix.rowHeaders.map((header: string, index: number): DocumentColumn => ({
      id: pivotLabelColumnId(index),
      header,
      type: "text",
      widthHint: null,
      formulas: false,
    })),
    ...matrix.columns.map((column): DocumentColumn => ({
      id: column.id,
      header: column.path.at(-1) ?? column.id,
      type: matrix.valueType,
      widthHint: null,
      formulas: false,
    })),
  ];
  if (matrix.columns.length === 0) {
    return { ok: false, error: { code: "no-columns", message: "The pivot has no value columns." } };
  }
  const rows: DocumentRow[] = matrix.rows.map((row: PivotExportRow): DocumentRow => {
    const cells = [...labelCells(row.labels), ...row.values.map(valueCell)];
    const depth = row.depth ?? 0;
    return row.kind === "data"
      ? { kind: "data", id: row.id, depth, cells }
      : { kind: "subtotal", label: row.labels.join(" / "), depth, cells };
  });
  const groupPaths = [
    ...matrix.rowHeaders.map((): readonly string[] => []),
    ...matrix.columns.map((column): readonly string[] => column.path.slice(0, -1)),
  ];
  const levels = Math.max(0, ...groupPaths.map((path: readonly string[]): number => path.length));
  const totals = matrix.totals;
  const created = createTableDocument({
    title: matrix.title,
    columns,
    headerGroups: headerGroupRows(
      groupPaths.map((path: readonly string[]): readonly string[] =>
        path.length === levels ? path : [...path, ...Array.from({ length: levels - path.length }, (): string => "")],
      ),
    ),
    rows,
    totals:
      totals === undefined
        ? null
        : {
            label: totals.label,
            cells: [...labelCells([totals.label]), ...totals.values.map(valueCell)],
          },
    page: matrix.page,
  });
  return { ok: true, document: created.document, warnings: created.warnings };
}
