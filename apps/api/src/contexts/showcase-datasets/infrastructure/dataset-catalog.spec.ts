import { type DatasetField, ShowcaseDataset } from "../domain/showcase-dataset.js";
import { datasetCatalog } from "./dataset-catalog.js";

/** A field of the test dataset. */
function field(name: string, kind: DatasetField["kind"], options: Partial<DatasetField> = {}): DatasetField {
  return {
    name,
    kind,
    nullable: true,
    sortable: true,
    searchable: false,
    facetable: false,
    editable: false,
    options: null,
    groupable: false,
    measure: null,
    ...options,
  };
}

const dataset = new ShowcaseDataset({
  id: "mixed",
  rowId: "id",
  fields: [
    field("id", "text", { nullable: false, searchable: true }),
    field("name", "text", { searchable: true }),
    field("amount", "number"),
    field("at", "instant"),
    field("paid", "boolean"),
    field("toString", "text"),
    field("hidden", "number", { searchable: true }),
  ],
  rows: [{ id: "A", name: "Avelo", amount: 5, at: 1_767_225_600_000, paid: true, hidden: 1 }],
});

describe("datasetCatalog", () => {
  const catalog = datasetCatalog(dataset);
  const read = (
    name: string,
    row: Record<string, string | number | boolean | null | number[]>,
  ): string | number | boolean | null => catalog.fields.get(name)?.read(row) ?? null;

  it("lists every field of the dataset, searches its searchable text fields and ends every order with its id", () => {
    expect([...catalog.fields.keys()]).toEqual(["id", "name", "amount", "at", "paid", "toString", "hidden"]);
    expect(catalog.searchFields.map(({ name }) => name)).toEqual(["id", "name"]);
    expect(catalog.idField.name).toBe("id");
  });

  it("is made once per dataset", () => {
    expect(datasetCatalog(dataset)).toBe(catalog);
  });

  it("reads a value of the field's kind, and anything else as empty", () => {
    expect(read("name", { name: "Avelo" })).toBe("Avelo");
    expect(read("name", { name: 5 })).toBeNull();
    expect(read("amount", { amount: 5 })).toBe(5);
    expect(read("amount", { amount: "5" })).toBeNull();
    expect(read("amount", { amount: Number.NaN })).toBeNull();
    expect(read("at", { at: 1 })).toBe(1);
    expect(read("paid", { paid: false })).toBe(false);
    expect(read("paid", { paid: "yes" })).toBeNull();
    expect(read("amount", { amount: [1] })).toBeNull();
    expect(read("name", {})).toBeNull();
  });

  it("never reads a name from the prototype", () => {
    expect(read("toString", {})).toBeNull();
  });
});
