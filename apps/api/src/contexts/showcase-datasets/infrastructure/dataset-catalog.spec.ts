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
    field("dueOn", "date", { searchable: true }),
    field("tags", "multi", { sortable: false, searchable: true }),
  ],
  rows: [{ id: "A", name: "Avelo", amount: 5, at: 1_767_225_600_000, paid: true, hidden: 1, dueOn: "2026-03-07", tags: ["ops"] }],
});

describe("datasetCatalog", () => {
  const catalog = datasetCatalog(dataset);
  const read = (
    name: string,
    row: Record<string, string | number | boolean | null | (string | number)[]>,
  ): string | number | boolean | null => catalog.fields.get(name)?.read(row) ?? null;

  it("lists every field of the dataset, searches its searchable text and list fields and ends every order with its id", () => {
    expect([...catalog.fields.keys()]).toEqual(["id", "name", "amount", "at", "paid", "toString", "hidden", "dueOn", "tags"]);
    expect(catalog.searchFields.map(({ name }) => name)).toEqual(["id", "name", "tags"]);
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
    expect(read("name", { name: "" })).toBeNull();
    expect(read("name", {})).toBeNull();
  });

  it("reads a calendar day of a date field, and the texts of a list", () => {
    const readList = (row: Record<string, string | (string | number)[]>): readonly string[] =>
      catalog.fields.get("tags")?.readList?.(row) ?? ["unread"];

    expect(read("dueOn", { dueOn: "2026-03-07" })).toBe("2026-03-07");
    expect(read("dueOn", { dueOn: "7 March" })).toBeNull();
    expect(readList({ tags: ["ops", 3, "", "billing"] })).toEqual(["ops", "billing"]);
    expect(read("tags", { tags: ["ops", "billing"] })).toBe("ops, billing");
    expect(readList({ tags: "ops" })).toEqual([]);
    expect(read("tags", { tags: [] })).toBeNull();
    expect(catalog.fields.get("name")?.readList).toBeUndefined();
  });

  it("lets every field but the id read as empty", () => {
    expect([...catalog.fields.values()].filter(({ nullable }) => !nullable).map(({ name }) => name)).toEqual(["id"]);
  });

  it("never reads a name from the prototype", () => {
    expect(read("toString", {})).toBeNull();
  });
});
