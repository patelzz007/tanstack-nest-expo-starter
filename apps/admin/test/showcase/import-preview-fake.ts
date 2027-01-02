// The API's preview of pasted lines, as the admin's tests answer it (#51, D21): the text split by the kit's CSV engine,
// each column mapped to the field its heading names (or the mapping sent), and each line checked as the API checks an
// added text row: a field that cannot be empty, one of a field's choices, and an email that is an address. The API's
// own tests check the preview itself; this keeps an example's test to what the example shows.

import type {
  GridPage,
  ShowcaseDatasetMeta,
  ShowcaseField,
  ShowcaseImportLine,
  ShowcaseImportPreview,
  ShowcaseImportPreviewRequest,
} from "@repo/contracts";
import { parseCsv } from "@repo/ui-kit-logic";

/** An address: something, an at sign, a domain with a dot, and no spaces. */
const EMAIL_ADDRESS = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

/** Why a cell does not fit a text field, as the API says it, or `null` when it does. */
function misfitOf(field: ShowcaseField, cell: string): string | null {
  if (cell === "") return field.nullable ? null : "This field cannot be empty";
  if (field.options !== null && !field.options.includes(cell)) return "This field takes one of its choices";
  return field.name === "email" && !EMAIL_ADDRESS.test(cell) ? "This field takes an email address" : null;
}

/** The preview the API answers for `request` over a dataset described by `meta`. */
export function previewOf(
  meta: ShowcaseDatasetMeta,
  { text, mapping, query }: ShowcaseImportPreviewRequest,
): ShowcaseImportPreview {
  const [headings = [], ...rows] = parseCsv(text)
    .rows.map((row) => [...row.fields])
    .filter((fields) => fields.some((field) => field.trim() !== ""));
  const settable = meta.fields.filter((field) => field.name !== meta.rowId);
  const used =
    mapping ?? headings.map((heading) => settable.find((field) => field.name === heading.trim().toLowerCase())?.name ?? null);
  const ready: Record<string, string>[] = [];
  const lines = rows.map((cells, index): ShowcaseImportLine => {
    const values = new Map<string, string>();
    used.forEach((name, column) => {
      if (name !== null) values.set(name, (cells.at(column) ?? "").trim());
    });
    let problem: ShowcaseImportLine["problem"] = null;
    for (const field of settable) {
      const message = misfitOf(field, values.get(field.name) ?? "");
      if (problem === null && message !== null) problem = { field: field.name, message };
    }
    if (problem === null) ready.push(Object.fromEntries(values));
    return { id: `line-${String(index + 2)}`, line: index + 2, cells, problem };
  });
  const { pageIndex, pageSize } = query.pagination.kind === "offset" ? query.pagination : { pageIndex: 0, pageSize: 50 };
  const page: GridPage<ShowcaseImportLine> = {
    rows: lines.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize),
    total: lines.length,
    nextCursor: null,
  };
  return { headings, mapping: used, lineCount: lines.length, ready, page };
}
