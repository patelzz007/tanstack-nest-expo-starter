import { describe, expect, it } from "vite-plus/test";

import {
  encodeOutput,
  gridContract,
  parseInput,
  parseOutput,
  SHOWCASE_MAX_CHANGED_FIELDS,
  SHOWCASE_MAX_TEXT_LENGTH,
  ShowcaseDatasetIdSchema,
  type ShowcaseDatasetMeta,
  ShowcaseDatasetMetaSchema,
  ShowcaseRowChangeSchema,
  ShowcaseRowParamsSchema,
} from "../index.js";

const { showcaseDatasets } = gridContract;

const meta: ShowcaseDatasetMeta = {
  id: "invoice-manager",
  scenario: {
    id: "invoice-manager",
    number: "27",
    title: "Invoice Manager",
    catalogue: "advanced",
    entry: "DataTable",
    preset: "financial",
  },
  rowId: "id",
  total: 120,
  fields: [
    {
      name: "id",
      kind: "text",
      nullable: false,
      sortable: true,
      searchable: true,
      facetable: false,
      editable: false,
      options: null,
      groupable: false,
      measure: null,
    },
    {
      name: "issuedAt",
      kind: "instant",
      nullable: false,
      sortable: true,
      searchable: false,
      facetable: false,
      editable: false,
      options: null,
      groupable: false,
      measure: null,
    },
  ],
  columns: [{ id: "customer", header: "Customer", renderer: "text" }],
  kpis: [{ id: "outstanding", label: "Outstanding", value: { current: 1 } }],
  workbook: null,
};

describe("ShowcaseDatasetIdSchema", () => {
  it.each(["invoice-manager", "team-members-200", "a"])("takes %s", (id) => {
    expect(ShowcaseDatasetIdSchema.parse(id)).toBe(id);
  });

  it.each(["", "Invoice", "invoice_manager", "-invoice", "invoice--manager", "__proto__", "../data", "a".repeat(65)])(
    "refuses %j",
    (id) => {
      expect(ShowcaseDatasetIdSchema.safeParse(id).success).toBe(false);
    },
  );

  it("names a row by the dataset and a bounded id", () => {
    expect(ShowcaseRowParamsSchema.parse({ id: "audit-log", rowId: "EVT-0000001" })).toEqual({
      id: "audit-log",
      rowId: "EVT-0000001",
    });
    expect(ShowcaseRowParamsSchema.safeParse({ id: "audit-log", rowId: "x".repeat(129) }).success).toBe(false);
    expect(ShowcaseRowParamsSchema.safeParse({ id: "audit-log", rowId: "" }).success).toBe(false);
  });
});

describe("the showcase datasets' endpoints", () => {
  const query = {
    sorting: [{ field: "customer", direction: "asc", nulls: "last" }],
    filter: null,
    search: "tech",
    pagination: { kind: "offset", pageIndex: 0, pageSize: 10 },
    grouping: [],
  };

  it("reads a grid query for a dataset named in the path", () => {
    expect(parseInput(showcaseDatasets.page, { params: { id: "invoice-manager" }, body: query })).toEqual({
      params: { id: "invoice-manager" },
      body: query,
    });
    expect(() => parseInput(showcaseDatasets.page, { params: { id: "Invoice" }, body: query })).toThrow();
  });

  it("answers any JSON row, keeping every field", () => {
    const page = { rows: [{ id: "INV-1", timeline: [0, 1, 2], money: { amount: 5 }, note: null }], total: 1, nextCursor: null };

    expect(parseOutput(showcaseDatasets.page, encodeOutput(showcaseDatasets.page, page))).toEqual(page);
  });

  it("answers a dataset's metadata, with calendar days and lists, and refuses a field kind it does not know", () => {
    expect(parseOutput(showcaseDatasets.meta, encodeOutput(showcaseDatasets.meta, meta))).toEqual(meta);
    const field = {
      name: "tags",
      kind: "multi",
      nullable: false,
      sortable: false,
      searchable: false,
      facetable: false,
      editable: false,
      options: null,
      groupable: false,
      measure: null,
    };
    expect(ShowcaseDatasetMetaSchema.safeParse({ ...meta, fields: [field] }).success).toBe(true);
    expect(ShowcaseDatasetMetaSchema.safeParse({ ...meta, fields: [{ ...field, kind: "date" }] }).success).toBe(true);
    expect(ShowcaseDatasetMetaSchema.safeParse({ ...meta, fields: [{ ...field, kind: "list" }] }).success).toBe(false);
  });

  it("exports a dataset as a CSV file", () => {
    expect(showcaseDatasets.export).toMatchObject({ kind: "download", method: "QUERY", mediaType: "text/csv" });
  });
});

describe("ShowcaseRowChangeSchema", () => {
  it("sets scalar values, with or without the version the editor saw", () => {
    const change = { changes: { status: "Paid", amount: 12, urgent: true, note: null }, version: 3 };

    expect(ShowcaseRowChangeSchema.parse(change)).toEqual(change);
    expect(ShowcaseRowChangeSchema.parse({ changes: { status: "Paid" }, version: null }).version).toBeNull();
  });

  it.each([
    ["no field", { changes: {}, version: null }],
    ["a reserved field", { changes: { ["__proto__"]: 1 }, version: null }],
    ["an object value", { changes: { money: { amount: 1 } }, version: null }],
    ["a text too long", { changes: { note: "x".repeat(SHOWCASE_MAX_TEXT_LENGTH + 1) }, version: null }],
    ["an infinite number", { changes: { amount: Number.POSITIVE_INFINITY }, version: null }],
    ["version 0", { changes: { amount: 1 }, version: 0 }],
    ["another key", { changes: { amount: 1 }, version: null, row: {} }],
  ])("refuses %s", (_, change) => {
    expect(ShowcaseRowChangeSchema.safeParse(change).success).toBe(false);
  });

  it(`sets at most ${String(SHOWCASE_MAX_CHANGED_FIELDS)} fields at once`, () => {
    const many = Object.fromEntries(
      Array.from({ length: SHOWCASE_MAX_CHANGED_FIELDS + 1 }, (_, index) => [`f${String(index)}`, index]),
    );

    expect(ShowcaseRowChangeSchema.safeParse({ changes: many, version: null }).success).toBe(false);
  });

  it("answers the row's new version, never the row", () => {
    expect(encodeOutput(showcaseDatasets.changeRow, { rowId: "INV-1", version: 2 })).toEqual({
      success: true,
      data: { rowId: "INV-1", version: 2 },
      meta: {},
    });
  });
});
