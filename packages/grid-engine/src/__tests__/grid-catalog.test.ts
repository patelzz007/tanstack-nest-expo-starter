import { describe, expect, it } from "vite-plus/test";

import { defineGridCatalog, type GridFieldSpec } from "../grid-catalog.js";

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
    expect(() => defineGridCatalog([id, size], { search: ["size"], id: "id" })).toThrow("text and multi fields only");
  });

  it("reads a multi field as a list that neither sorts nor groups, and never groups by a date", () => {
    const tags: GridFieldSpec<Thing> = { ...size, name: "tags", kind: "multi", sortable: false, readList: (): string[] => [] };
    const catalog = defineGridCatalog([id, tags], { search: ["id", "tags"], id: "id" });
    const due: GridFieldSpec<Thing> = { ...size, name: "due", kind: "date" };

    expect(catalog.searchFields).toEqual([id, tags]);
    expect(() => defineGridCatalog([id, { ...tags, readList: undefined }], { search: [], id: "id" })).toThrow(
      "reads a list if and only if it is a multi field",
    );
    expect(() => defineGridCatalog([id, { ...size, readList: (): string[] => [] }], { search: [], id: "id" })).toThrow(
      "reads a list if and only if it is a multi field",
    );
    expect(() => defineGridCatalog([id, { ...tags, sortable: true }], { search: [], id: "id" })).toThrow("does not sort");
    expect(() => defineGridCatalog([id, { ...tags, groupable: true }], { search: [], id: "id" })).toThrow(
      "holds multi values, which the analytics do not group by",
    );
    expect(() => defineGridCatalog([id, { ...due, groupable: true }], { search: [], id: "id" })).toThrow("holds date values");
    expect(defineGridCatalog([id, due], { search: [], id: "id" }).fields.get("due")).toBe(due);
  });

  it("refuses a unique field that cannot be sorted or may be empty", () => {
    expect(() => defineGridCatalog([{ ...id, sortable: false }], { search: [], id: "id" })).toThrow("sortable and never empty");
    expect(() => defineGridCatalog([{ ...id, nullable: true }], { search: [], id: "id" })).toThrow("sortable and never empty");
  });
});

describe("the analytics allow-list", () => {
  it("keeps which fields group and how each measure aggregates", () => {
    const catalog = defineGridCatalog(
      [
        { ...id, groupable: true },
        { ...size, measure: { kind: "money", currency: "MYR" } },
      ],
      {
        search: [],
        id: "id",
      },
    );

    expect(catalog.fields.get("id")?.groupable).toBe(true);
    expect(catalog.fields.get("size")?.measure).toEqual({ kind: "money", currency: "MYR" });
  });

  it("refuses a measure that holds no numbers, and money in no currency", () => {
    expect(() => defineGridCatalog([{ ...id, measure: { kind: "number" } }], { search: [], id: "id" })).toThrow(
      "holds no numbers",
    );
    expect(() =>
      defineGridCatalog([id, { ...size, measure: { kind: "money", currency: "myr" } }], { search: [], id: "id" }),
    ).toThrow("names no ISO 4217 currency");
  });
});
