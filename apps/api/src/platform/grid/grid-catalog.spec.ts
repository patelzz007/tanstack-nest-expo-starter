import { defineGridCatalog, type GridFieldSpec } from "./grid-catalog.js";

interface Thing {
  readonly id: string;
  readonly size: number;
}

const id: GridFieldSpec<Thing> = {
  name: "id",
  kind: "text",
  nullable: false,
  sortable: true,
  read: (thing: Thing): string => thing.id,
};
const size: GridFieldSpec<Thing> = {
  name: "size",
  kind: "number",
  nullable: false,
  sortable: true,
  read: (thing: Thing): number => thing.size,
};

describe("defineGridCatalog", () => {
  it("lists the fields by name, with the search fields and the unique field", () => {
    const catalog = defineGridCatalog([id, size], { search: ["id"], id: "id" });

    expect([...catalog.fields.keys()]).toEqual(["id", "size"]);
    expect(catalog.searchFields).toEqual([id]);
    expect(catalog.idField).toBe(id);
  });

  it.each(["AND", "OR", "NOT", "__proto__", "id"])("refuses a field named %s, reserved or repeated", (name) => {
    expect(() => defineGridCatalog([id, { ...size, name }], { search: [], id: "id" })).toThrow("is reserved or repeated");
  });

  it("refuses a search field that is unknown or not text", () => {
    expect(() => defineGridCatalog([id, size], { search: ["missing"], id: "id" })).toThrow("has no field missing");
    expect(() => defineGridCatalog([id, size], { search: ["size"], id: "id" })).toThrow("text fields only");
  });

  it("refuses a unique field that cannot be sorted or may be empty", () => {
    expect(() => defineGridCatalog([{ ...id, sortable: false }], { search: [], id: "id" })).toThrow("sortable and never empty");
    expect(() => defineGridCatalog([{ ...id, nullable: true }], { search: [], id: "id" })).toThrow("sortable and never empty");
  });
});
