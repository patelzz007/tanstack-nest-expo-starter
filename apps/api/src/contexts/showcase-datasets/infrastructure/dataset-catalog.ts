// A dataset's allow-list as the grid protocol reads it (`platform/grid/grid-catalog.ts`): each field the dataset lists,
// read from a row only when its value is of the field's kind, so a value of another kind counts as empty, as the
// client's catalogue always read it. Empty text, and a list with no text in it, count as empty too. Only the listed
// fields reach a query; a name from a request never reads a row.
import { z } from "zod";

import { defineGridCatalog, type GridCatalog, type GridFieldSpec, type GridScalar } from "../../../platform/grid/grid-catalog.js";
import {
  type DatasetField,
  type DatasetJson,
  type DatasetRow,
  isDatasetDay,
  isDatasetNumber,
  isDatasetText,
  type ShowcaseDataset,
} from "../domain/showcase-dataset.js";

/** Any list of JSON values, of which a multi field keeps the texts. */
const ListSchema = z.array(z.json());

/** Whether a value is text that is not empty. */
function isFilledText(value: DatasetJson | undefined): value is string {
  return isDatasetText(value) && value !== "";
}

/** The texts of a stored list, in their order; none for a value that is not a list. Other values in it are skipped. */
function textsOf(value: DatasetJson | undefined): readonly string[] {
  const list = ListSchema.safeParse(value);
  return list.success ? list.data.filter(isFilledText) : [];
}

/** A stored value as the field's kind reads it, or `null`. A multi field reads as its texts, joined as an export writes them. */
function scalarOf(field: DatasetField, value: DatasetJson | undefined): GridScalar {
  switch (field.kind) {
    case "text":
      return isFilledText(value) ? value : null;
    case "date":
      return isDatasetDay(value) ? value : null;
    case "number":
    case "instant":
      return isDatasetNumber(value) ? value : null;
    case "boolean":
      return value === true || value === false ? value : null;
    case "multi": {
      const texts = textsOf(value);
      return texts.length === 0 ? null : texts.join(", ");
    }
  }
}

/**
 * One field of the grid catalog. Any field but the id may read as empty, whatever the stored rows hold, because a value
 * of another kind reads so: so a grid may ask for the empty ones of any field, and "is not" also finds them.
 */
function specOf(field: DatasetField, rowId: string): GridFieldSpec<DatasetRow> {
  const { name, kind, sortable, groupable, measure } = field;
  const nullable = name !== rowId;
  // A row's own field only: `Object.hasOwn` keeps a name like `toString` from reading the prototype.
  const stored = (row: DatasetRow): DatasetJson | undefined => (Object.hasOwn(row, name) ? row[name] : undefined);
  const read = (row: DatasetRow): GridScalar => scalarOf(field, stored(row));
  const base = { name, kind, nullable, sortable, groupable, read };
  const list = kind === "multi" ? { readList: (row: DatasetRow): readonly string[] => textsOf(stored(row)) } : {};
  return measure === null ? { ...base, ...list } : { ...base, ...list, measure };
}

const CATALOGS = new WeakMap<ShowcaseDataset, GridCatalog<DatasetRow>>();

/** The grid catalog of a dataset, made once. The global search looks in its searchable text, choice and list fields. */
export function datasetCatalog(dataset: ShowcaseDataset): GridCatalog<DatasetRow> {
  const held = CATALOGS.get(dataset);
  if (held !== undefined) return held;
  const catalog = defineGridCatalog<DatasetRow>(
    dataset.fields.map((field: DatasetField): GridFieldSpec<DatasetRow> => specOf(field, dataset.rowId)),
    {
      search: dataset.fields
        .filter(({ searchable, kind }: DatasetField): boolean => searchable && (kind === "text" || kind === "multi"))
        .map(({ name }: DatasetField): string => name),
      id: dataset.rowId,
    },
  );
  CATALOGS.set(dataset, catalog);
  return catalog;
}
