// The table of a server export (answer 38): every row a query matches, in its order, as text in the columns asked for.
// Only fields of the catalog can be columns, so an export never leaks a field the grid may not show (spec §10).
import type { GridExportColumn, GridExportRequest } from "@repo/contracts";

import { ApiException } from "../errors/api-exception.js";
import type { CsvTable } from "../export/csv.js";
import { instantText } from "../export/instant-text.js";
import type { GridCatalog, GridFieldSpec } from "./grid-catalog.js";
import { GridIssues } from "./grid-predicate.js";
import { selectRows } from "./in-memory-grid.js";

/**
 * A row's field as the text of a cell: the field's own export text if it has one, an instant in the viewer's time zone,
 * an empty value as nothing.
 */
function cellText<TRow>(spec: GridFieldSpec<TRow>, row: TRow, timeZone: string): string {
  if (spec.exportText !== undefined) return spec.exportText(row);
  const value = spec.read(row);
  if (value === null) return "";
  return spec.kind === "instant" ? instantText(Number(value), timeZone) : String(value);
}

/** The rows as text, made one at a time as they are read. */
function* textRows<TRow>(rows: readonly TRow[], specs: readonly GridFieldSpec<TRow>[], timeZone: string): Generator<string[]> {
  for (const row of rows) yield specs.map((spec: GridFieldSpec<TRow>): string => cellText(spec, row, timeZone));
}

/**
 * The headings and rows of an export. The query is checked and run before this returns, so a bad request fails before
 * anything is written; the rows become text only as the file is written.
 */
export function exportTable<TRow>(rows: readonly TRow[], catalog: GridCatalog<TRow>, request: GridExportRequest): CsvTable {
  const issues = new GridIssues();
  const specs = request.columns.flatMap(({ field }: GridExportColumn, index: number): GridFieldSpec<TRow>[] => {
    const spec = catalog.fields.get(field);
    if (spec === undefined) issues.add(`body.columns.${index}.field`, `No column ${field} can be exported`);
    return spec === undefined ? [] : [spec];
  });
  if (!issues.isEmpty) throw new ApiException("VALIDATION_FAILED", "The grid query is not valid", issues.toFieldErrors());

  return {
    header: request.columns.map(({ header }: GridExportColumn): string => header),
    rows: textRows(selectRows(rows, catalog, request, "body"), specs, request.timeZone),
  };
}
