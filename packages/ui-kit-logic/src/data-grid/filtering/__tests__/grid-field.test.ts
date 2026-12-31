import { describe, expect, it } from "vite-plus/test";

import {
  createGridFieldCatalog,
  createMemoryGridWarnings,
  type GridCell,
  type GridCellInput,
  type GridFieldDefinition,
  gridFieldDefaults,
  readGridCell,
} from "../../index";

interface Row {
  readonly value: GridCellInput;
}

const field = (kind: GridFieldDefinition<Row>["kind"]): GridFieldDefinition<Row> => ({
  id: "value",
  kind,
  label: "Value",
  read: (row: Row): GridCellInput => row.value,
});

/** Reads `value` as a field of `kind`. */
function read(kind: GridFieldDefinition<Row>["kind"], value: GridCellInput): GridCell {
  const catalog = createGridFieldCatalog([field(kind)], createMemoryGridWarnings());
  const resolved = catalog.get("value");
  if (resolved === undefined) throw new Error("The field is missing");
  return readGridCell(resolved, { value });
}

describe("gridFieldDefaults", () => {
  it("filters every kind, sorts all but lists, and searches free text, enums and lists", () => {
    expect(gridFieldDefaults("text")).toEqual({ filterable: true, sortable: true, searchable: true });
    expect(gridFieldDefaults("number")).toEqual({ filterable: true, sortable: true, searchable: false });
    expect(gridFieldDefaults("enum").searchable).toBe(true);
    expect(gridFieldDefaults("multi")).toEqual({ filterable: true, sortable: false, searchable: true });
  });
});

describe("createGridFieldCatalog", () => {
  it("keeps the fields in order, fills the flags and gives the policies a server would use", () => {
    const warnings = createMemoryGridWarnings();
    const catalog = createGridFieldCatalog<Row>(
      [
        { ...field("text"), id: "title" },
        { ...field("enum"), id: "status", sortable: false, options: [{ value: "A", label: "Active" }], comparator: "rank" },
      ],
      warnings,
    );
    expect(catalog.fields.map((each) => each.id)).toEqual(["title", "status"]);
    expect(catalog.get("status")).toMatchObject({ sortable: false, searchable: true, comparator: "rank" });
    expect(catalog.get("title")).toMatchObject({ options: [], comparator: null });
    expect(catalog.get("nope")).toBeUndefined();
    expect([...catalog.policies]).toEqual([
      ["title", { kind: "text", filterable: true, sortable: true, searchable: true }],
      ["status", { kind: "enum", filterable: true, sortable: false, searchable: true }],
    ]);
    expect(warnings.list()).toEqual([]);
  });

  it("leaves out a field whose id is not a wire field, with a warning", () => {
    const warnings = createMemoryGridWarnings();
    const catalog = createGridFieldCatalog<Row>([{ ...field("text"), id: "__proto__" }], warnings);
    expect(catalog.fields).toEqual([]);
    expect(warnings.list()).toEqual([
      { code: "invalid-column", subject: "__proto__", message: '"__proto__" is not a valid field id; it is not queried' },
    ]);
  });

  it("throws on two fields with one id", () => {
    expect(() => createGridFieldCatalog<Row>([field("text"), field("number")], createMemoryGridWarnings())).toThrow(
      'The data grid has two columns with the id "value"',
    );
  });
});

describe("readGridCell", () => {
  it("reads text with its folded form, and a number in a text field as its text", () => {
    expect(read("text", "Émile")).toEqual({ kind: "text", value: "Émile", folded: "emile" });
    expect(read("text", 42)).toEqual({ kind: "text", value: "42", folded: "42" });
  });

  it("reads numbers, instants (numbers or dates), flags, dates and keys", () => {
    expect(read("number", 1.5)).toEqual({ kind: "number", value: 1.5 });
    expect(read("instant", 1_767_225_600_000)).toEqual({ kind: "number", value: 1_767_225_600_000 });
    expect(read("instant", new Date(1_767_225_600_000))).toEqual({ kind: "number", value: 1_767_225_600_000 });
    expect(read("boolean", false)).toEqual({ kind: "boolean", value: false });
    expect(read("date", "2027-01-01")).toEqual({ kind: "date", value: "2027-01-01" });
    expect(read("enum", "ACTIVE")).toEqual({ kind: "key", value: "ACTIVE" });
    expect(read("enum", 3)).toEqual({ kind: "key", value: 3 });
    expect(read("multi", ["a", 2])).toEqual({ kind: "list", values: ["a", 2] });
  });

  it("reads empty values, and values of the wrong type, as empty", () => {
    const empty = { kind: "empty" };
    expect(read("text", "")).toEqual(empty);
    expect(read("text", null)).toEqual(empty);
    expect(read("number", Number.NaN)).toEqual(empty);
    expect(read("number", "3")).toEqual(empty);
    expect(read("instant", new Date(Number.NaN))).toEqual(empty);
    expect(read("instant", undefined)).toEqual(empty);
    expect(read("boolean", "true")).toEqual(empty);
    expect(read("date", "1 January")).toEqual(empty);
    expect(read("enum", "")).toEqual(empty);
    expect(read("multi", [])).toEqual(empty);
    expect(read("multi", "a")).toEqual(empty);
  });
});
