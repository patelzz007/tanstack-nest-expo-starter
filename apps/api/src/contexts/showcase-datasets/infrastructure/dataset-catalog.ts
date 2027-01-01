// A dataset's allow-list as the grid protocol reads it (`platform/grid/grid-catalog.ts`): each field the dataset lists,
// read from a row only when its value is of the field's kind, so a value of another kind counts as empty, as the
// client's catalogue always read it. Only the listed fields reach a query; a name from a request never reads a row.
import { defineGridCatalog, type GridCatalog, type GridFieldSpec, type GridScalar } from "../../../platform/grid/grid-catalog.js";
import {
  type DatasetField,
  type DatasetJson,
  type DatasetRow,
  isDatasetNumber,
  isDatasetText,
  type ShowcaseDataset,
} from "../domain/showcase-dataset.js";

/** A stored value as the field's kind reads it, or `null`. */
function scalarOf(field: DatasetField, value: DatasetJson | undefined): GridScalar {
  switch (field.kind) {
    case "text":
      return isDatasetText(value) ? value : null;
    case "number":
    case "instant":
      return isDatasetNumber(value) ? value : null;
    case "boolean":
      return value === true || value === false ? value : null;
  }
}

/** One field of the grid catalog. */
function specOf(field: DatasetField): GridFieldSpec<DatasetRow> {
  const { name, kind, nullable, sortable, groupable, measure } = field;
  // A row's own field only: `Object.hasOwn` keeps a name like `toString` from reading the prototype.
  const read = (row: DatasetRow): GridScalar => (Object.hasOwn(row, name) ? scalarOf(field, row[name]) : null);
  return measure === null
    ? { name, kind, nullable, sortable, groupable, read }
    : { name, kind, nullable, sortable, groupable, measure, read };
}

const CATALOGS = new WeakMap<ShowcaseDataset, GridCatalog<DatasetRow>>();

/** The grid catalog of a dataset, made once. The global search looks in its searchable text fields. */
export function datasetCatalog(dataset: ShowcaseDataset): GridCatalog<DatasetRow> {
  const held = CATALOGS.get(dataset);
  if (held !== undefined) return held;
  const catalog = defineGridCatalog<DatasetRow>(dataset.fields.map(specOf), {
    search: dataset.fields
      .filter(({ searchable, kind }: DatasetField): boolean => searchable && kind === "text")
      .map(({ name }: DatasetField): string => name),
    id: dataset.rowId,
  });
  CATALOGS.set(dataset, catalog);
  return catalog;
}
