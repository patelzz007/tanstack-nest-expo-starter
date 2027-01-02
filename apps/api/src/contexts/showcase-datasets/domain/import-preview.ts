// A preview of pasted lines for a dataset (#51, D21): each line read, mapped to the dataset's fields and checked
// against the rules an added row keeps, with the values of the lines that will import. Nothing is stored: the import
// adds those values, and the API checks them again then.

import { pastedLines } from "./pasted-lines.js";
import {
  type DatasetField,
  type DatasetNewValue,
  type DatasetRow,
  isDatasetNumber,
  ShowcaseDataset,
} from "./showcase-dataset.js";

/** Why a line will not import: the first field that is refused, and why. */
export interface ImportProblem {
  readonly field: string;
  readonly message: string;
}

/** One pasted line: its id, the line of the text it stands on, its cells, and why it will not import, or `null`. */
export interface ImportLine {
  readonly id: string;
  readonly line: number;
  readonly cells: readonly string[];
  readonly problem: ImportProblem | null;
}

/** The headings, the mapping the lines were read under, every line, and the values of each line that will import. */
export interface ImportPreview {
  readonly headings: readonly string[];
  readonly mapping: readonly (string | null)[];
  readonly lines: readonly ImportLine[];
  readonly ready: readonly ReadonlyMap<string, DatasetNewValue>[];
}

/** The line of the text a first data line stands on: the text's first line is the headings. */
const FIRST_DATA_LINE = 2;

/** The fields a new row may be given: all but the id and the place in a manual order, which the API sets. */
export function settableFields(dataset: ShowcaseDataset): readonly DatasetField[] {
  return dataset.fields.filter(
    (field: DatasetField): boolean => field.name !== dataset.rowId && field.name !== dataset.orderField,
  );
}

/** The field each heading names, matched without case or surrounding spaces, or `null` when it names none. */
export function guessedMapping(headings: readonly string[], fields: readonly DatasetField[]): (string | null)[] {
  return headings.map((heading: string): string | null => {
    const name = heading.trim().toLowerCase();
    return fields.find((field: DatasetField): boolean => field.name.toLowerCase() === name)?.name ?? null;
  });
}

/**
 * A cell as a value of `field`: a blank cell is empty; a number or an instant is read as a number, a true or false as
 * one; a list is its texts between semicolons. A cell that does not read as its kind stays text, so the check says why.
 */
export function importedValue(field: DatasetField | undefined, cell: string): DatasetNewValue {
  const text = cell.trim();
  if (field?.kind === "multi") {
    return text
      .split(";")
      .map((part: string): string => part.trim())
      .filter((part: string): boolean => part !== "");
  }
  if (text === "") return null;
  switch (field?.kind) {
    case "number":
    case "instant":
      return isDatasetNumber(Number(text)) ? Number(text) : text;
    case "boolean":
      return text === "true" || (text === "false" ? false : text);
    default:
      return text;
  }
}

/** The first of `issues`, or `null` when there are none. */
function firstProblem(issues: ReadonlyMap<string, string>): ImportProblem | null {
  for (const [field, message] of issues) return { field, message };
  return null;
}

/**
 * A preview of `text` for `dataset`: its first line the headings, each column filling the field `mapping` names (or the
 * field its heading names when there is no mapping), each line checked as a new row would be.
 */
export function previewImport(dataset: ShowcaseDataset, text: string, mapping: readonly (string | null)[] | null): ImportPreview {
  const [headings = [], ...rows] = pastedLines(text);
  const used = mapping ?? guessedMapping(headings, settableFields(dataset));
  const fields = new Map(dataset.fields.map((field: DatasetField): [string, DatasetField] => [field.name, field]));
  const ready: ReadonlyMap<string, DatasetNewValue>[] = [];
  const lines = rows.map((cells: readonly string[], index: number): ImportLine => {
    const values = new Map<string, DatasetNewValue>();
    for (const [column, name] of used.entries()) {
      if (name !== null) values.set(name, importedValue(fields.get(name), cells.at(column) ?? ""));
    }
    const problem = firstProblem(dataset.checkNew(values));
    if (problem === null) ready.push(values);
    return { id: `line-${String(index + FIRST_DATA_LINE)}`, line: index + FIRST_DATA_LINE, cells, problem };
  });
  return { headings, mapping: used, lines, ready };
}

/** The fields of the lines' own dataset: an id, and the line it stands on, by which a grid pages and sorts them. */
const LINE_FIELDS: readonly DatasetField[] = [
  {
    name: "id",
    kind: "text",
    nullable: false,
    sortable: true,
    searchable: false,
    facetable: false,
    editable: false,
    options: null,
    groupable: false,
    measure: null,
  },
  {
    name: "line",
    kind: "number",
    nullable: false,
    sortable: true,
    searchable: false,
    facetable: false,
    editable: false,
    options: null,
    groupable: false,
    measure: null,
  },
];

/** The lines as a dataset of their own, an id and a line number each, in the text's order, for a grid to page. */
export function linesDataset(datasetId: string, lines: readonly ImportLine[]): ShowcaseDataset {
  const rows = lines.map(({ id, line }: ImportLine): DatasetRow => ({ id, line }));
  return new ShowcaseDataset({ id: `${datasetId}-import`, rowId: "id", fields: LINE_FIELDS, rows });
}
