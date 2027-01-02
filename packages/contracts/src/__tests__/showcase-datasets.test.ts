import { describe, expect, it } from "vite-plus/test";

import {
  encodeOutput,
  gridContract,
  parseInput,
  parseOutput,
  toRequest,
  SHOWCASE_MAX_CHANGED_CELLS,
  SHOWCASE_MAX_CHANGED_FIELDS,
  SHOWCASE_MAX_FIELDS_OF_ROW,
  SHOWCASE_MAX_IMPORT_COLUMNS,
  SHOWCASE_MAX_IMPORT_TEXT_LENGTH,
  SHOWCASE_MAX_LIST_ITEMS,
  SHOWCASE_MAX_TEXT_LENGTH,
  ShowcaseCellsChangeSchema,
  ShowcaseDatasetIdSchema,
  type ShowcaseDatasetMeta,
  ShowcaseDatasetMetaSchema,
  ShowcaseImportPreviewRequestSchema,
  ShowcaseRowChangeSchema,
  ShowcaseRowCopySchema,
  ShowcaseRowMoveSchema,
  ShowcaseRowAddSchema,
  ShowcaseRowParamsSchema,
  ShowcaseRowsChangeSchema,
  ShowcaseSloWhatIfSchema,
  ShowcaseVisitBookingSchema,
  ShowcaseVisitReleaseSchema,
  type GridTreeQuery,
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
  const query: GridTreeQuery = {
    sorting: [{ field: "customer", direction: "asc", nulls: "last" }],
    filter: null,
    search: "tech",
    pagination: { kind: "offset", pageIndex: 0, pageSize: 10 },
    grouping: [],
  };

  it("reads a grid query for a dataset named in the path", () => {
    expect(parseInput(showcaseDatasets.page, { params: { id: "invoice-manager" }, body: query })).toEqual({
      params: { id: "invoice-manager" },
      query: {},
      body: query,
    });
    expect(() => parseInput(showcaseDatasets.page, { params: { id: "Invoice" }, body: query })).toThrow();
  });

  it("reads an SLO what-if from the address of a page or an analytics read, within its bounds", () => {
    const page = parseInput(showcaseDatasets.page, {
      params: { id: "slo-reliability-index" },
      query: { objective: "99.9", window: "28d" },
      body: query,
    });
    expect(page.query).toEqual({ objective: 99.9, window: "28d" });
    expect(ShowcaseSloWhatIfSchema.parse(undefined)).toEqual({});
    expect(ShowcaseSloWhatIfSchema.parse({ objective: "90" })).toEqual({ objective: 90 });
    for (const refused of [{ objective: "89.9" }, { objective: "100" }, { window: "14d" }, { level: "99" }]) {
      expect(ShowcaseSloWhatIfSchema.safeParse(refused).success).toBe(false);
    }
    expect(toRequest(showcaseDatasets.page, { params: { id: "slo" }, query: { window: "7d" }, body: query }).path).toBe(
      "/showcase-datasets/slo?window=7d",
    );
    expect(toRequest(showcaseDatasets.page, { params: { id: "slo" }, body: query }).path).toBe("/showcase-datasets/slo");
  });

  it("previews pasted lines under a mapping or none, bounded, and answers the lines with why each will not import", () => {
    const asked = { text: "name,email\nA,a@example.com", mapping: ["name", null], query };
    expect(parseInput(showcaseDatasets.importPreview, { params: { id: "import-customers" }, body: asked }).body).toEqual(asked);
    expect(toRequest(showcaseDatasets.importPreview, { params: { id: "import-customers" }, body: asked }).path).toBe(
      "/showcase-datasets/import-customers/import/preview",
    );
    for (const refused of [
      { ...asked, text: "x".repeat(SHOWCASE_MAX_IMPORT_TEXT_LENGTH + 1) },
      { ...asked, mapping: Array.from({ length: SHOWCASE_MAX_IMPORT_COLUMNS + 1 }, (): null => null) },
      { ...asked, mapping: undefined },
    ]) {
      expect(ShowcaseImportPreviewRequestSchema.safeParse(refused).success).toBe(false);
    }
    const preview = {
      headings: ["name", "email"],
      mapping: ["name", null],
      lineCount: 2,
      ready: [{ name: "A" }],
      page: {
        rows: [
          { id: "line-2", line: 2, cells: ["A", "a@example.com"], problem: null },
          { id: "line-3", line: 3, cells: ["", "b"], problem: { field: "name", message: "This field cannot be empty" } },
        ],
        total: 2,
        nextCursor: null,
      },
    };
    expect(parseOutput(showcaseDatasets.importPreview, encodeOutput(showcaseDatasets.importPreview, preview))).toEqual(preview);
  });

  it("reads a workbook's sheet by its address, and sets its cells, a formula as its text, bounded", () => {
    const sheet = { params: { id: "quote-lines", sheetId: "quote" }, body: query };
    expect(toRequest(showcaseDatasets.workbookSheet, sheet).path).toBe("/showcase-datasets/quote-lines/workbook/quote");
    expect(() => parseInput(showcaseDatasets.workbookSheet, { ...sheet, params: { id: "quote-lines", sheetId: "" } })).toThrow();
    const cells = {
      changes: [
        { rowId: "q-4", columnId: "total", value: "=B4*C4" },
        { rowId: "q-1", columnId: "quantity", value: null },
      ],
    };
    expect(parseInput(showcaseDatasets.changeCells, { params: sheet.params, body: cells }).body).toEqual(cells);
    for (const refused of [
      { changes: [] },
      { changes: Array.from({ length: SHOWCASE_MAX_CHANGED_CELLS + 1 }, () => ({ rowId: "r", columnId: "c", value: 1 })) },
      { changes: [{ rowId: "r", columnId: "c", value: [1] }] },
    ]) {
      expect(ShowcaseCellsChangeSchema.safeParse(refused).success).toBe(false);
    }
    expect(parseOutput(showcaseDatasets.changeCells, encodeOutput(showcaseDatasets.changeCells, { changed: 2 }))).toEqual({
      changed: 2,
    });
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

  it("exports a dataset as a CSV file, or as the workbook or PDF a request asks for", () => {
    expect(showcaseDatasets.export).toMatchObject({ kind: "download", method: "QUERY", mediaType: "text/csv" });
    expect(showcaseDatasets.export.mediaTypes).toEqual([
      "text/csv",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/pdf",
    ]);
  });
});

describe("ShowcaseRowChangeSchema", () => {
  it("sets scalar values, with or without the version the editor saw", () => {
    const change = { changes: { status: "Paid", amount: 12, urgent: true, note: null }, version: 3 };

    expect(ShowcaseRowChangeSchema.parse(change)).toEqual(change);
    expect(ShowcaseRowChangeSchema.parse({ changes: { status: "Paid" }, version: null }).version).toBeNull();
    expect(ShowcaseRowChangeSchema.parse({ changes: { tags: ["bulk", "fragile"] }, version: 2 }).changes).toEqual({
      tags: ["bulk", "fragile"],
    });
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

describe("adding, removing and changing all matching rows", () => {
  it("adds a row of values and lists, and answers its id and version", () => {
    const add = { values: { customer: "Aina", amount: 12, tags: ["vip", "new"], note: null } };
    expect(parseInput(showcaseDatasets.addRow, { params: { id: "invoice-manager" }, body: add })).toEqual({
      params: { id: "invoice-manager" },
      body: add,
    });
    expect(ShowcaseRowAddSchema.parse({ values: {} })).toEqual({ values: {} });
    expect(encodeOutput(showcaseDatasets.addRow, { rowId: "INV-81", version: 1 })).toEqual({
      success: true,
      data: { rowId: "INV-81", version: 1 },
      meta: {},
    });
  });

  it.each([
    ["an object value", { values: { money: { amount: 1 } } }],
    ["a list too long", { values: { tags: Array.from({ length: SHOWCASE_MAX_LIST_ITEMS + 1 }, () => "x") } }],
    ["a list of numbers", { values: { tags: [1] } }],
    [
      "too many fields",
      { values: Object.fromEntries(Array.from({ length: SHOWCASE_MAX_FIELDS_OF_ROW + 1 }, (_, n) => [`f${String(n)}`, 1])) },
    ],
    ["another key", { values: {}, id: "INV-1" }],
  ])("refuses an added row with %s", (_name, add) => {
    expect(ShowcaseRowAddSchema.safeParse(add).success).toBe(false);
  });

  it("removes a row, with the version in the address or none, and answers its id", () => {
    expect(
      parseInput(showcaseDatasets.removeRow, { params: { id: "invoice-manager", rowId: "INV-1" }, query: { version: "3" } }),
    ).toEqual({ params: { id: "invoice-manager", rowId: "INV-1" }, query: { version: 3 } });
    expect(parseInput(showcaseDatasets.removeRow, { params: { id: "invoice-manager", rowId: "INV-1" }, query: {} })).toEqual({
      params: { id: "invoice-manager", rowId: "INV-1" },
      query: {},
    });
    expect(() =>
      parseInput(showcaseDatasets.removeRow, { params: { id: "invoice-manager", rowId: "INV-1" }, query: { version: "0" } }),
    ).toThrow();
    expect(encodeOutput(showcaseDatasets.removeRow, { rowId: "INV-1" })).toEqual({
      success: true,
      data: { rowId: "INV-1" },
      meta: {},
    });
  });

  it("changes every row a filter and search match, and answers how many", () => {
    const change = {
      match: {
        filter: {
          kind: "group",
          combinator: "and",
          children: [{ kind: "condition", field: "status", operator: "eq", value: "Draft" }],
        },
        search: "",
      },
      changes: { status: "Sent" },
    };
    expect(ShowcaseRowsChangeSchema.parse(change)).toEqual(change);
    expect(ShowcaseRowsChangeSchema.safeParse({ ...change, changes: {} }).success).toBe(false);
    expect(ShowcaseRowsChangeSchema.safeParse({ ...change, version: 1 }).success).toBe(false);
    expect(encodeOutput(showcaseDatasets.changeMatching, { changed: 4 })).toEqual({
      success: true,
      data: { changed: 4 },
      meta: {},
    });
  });

  it("books the visits of picked sites or of every matching site, with the count confirmed", () => {
    const picked = { target: { kind: "rows", rowIds: ["SITE-001"] } };
    const matching = {
      target: { kind: "all-matching", match: { filter: null, search: "Kuantan" }, excludedRowIds: [], count: 2 },
    };
    expect(ShowcaseVisitBookingSchema.parse(picked)).toEqual(picked);
    expect(ShowcaseVisitBookingSchema.parse(matching)).toEqual(matching);
    expect(
      ShowcaseVisitBookingSchema.safeParse({ target: { kind: "all-matching", match: { filter: null, search: "" } } }).success,
    ).toBe(false);
    expect(encodeOutput(showcaseDatasets.bookVisits, { visits: [{ rowId: "SITE-001", day: "2026-12-29" }] })).toEqual({
      success: true,
      data: { visits: [{ rowId: "SITE-001", day: "2026-12-29" }] },
      meta: {},
    });
  });

  it("releases booked visits by site and day, and answers how many", () => {
    const release = { visits: [{ rowId: "SITE-001", day: "2026-12-29" }] };
    expect(ShowcaseVisitReleaseSchema.parse(release)).toEqual(release);
    expect(ShowcaseVisitReleaseSchema.safeParse({ visits: [{ rowId: "SITE-001", day: "29 Dec" }] }).success).toBe(false);
    expect(encodeOutput(showcaseDatasets.releaseVisits, { released: 1 })).toEqual({
      success: true,
      data: { released: 1 },
      meta: {},
    });
  });

  it("moves a row before another or last, at a version or any, and answers the moved row's version", () => {
    expect(ShowcaseRowMoveSchema.parse({ beforeRowId: "s-2", version: 1 })).toEqual({ beforeRowId: "s-2", version: 1 });
    expect(ShowcaseRowMoveSchema.parse({ beforeRowId: null, version: null })).toEqual({ beforeRowId: null, version: null });
    expect(ShowcaseRowMoveSchema.safeParse({ beforeRowId: "", version: null }).success).toBe(false);
    expect(ShowcaseRowMoveSchema.safeParse({ beforeRowId: null }).success).toBe(false);
    expect(showcaseDatasets.moveRow.path).toBe("/showcase-datasets/:id/rows/:rowId/move");
    expect(encodeOutput(showcaseDatasets.moveRow, { rowId: "s-3", version: 2 })).toEqual({
      success: true,
      data: { rowId: "s-3", version: 2 },
      meta: {},
    });
  });

  it("copies a row with fields set on the copy, and restores a removed row with no body", () => {
    expect(ShowcaseRowCopySchema.parse({ changes: { status: "draft" } })).toEqual({ changes: { status: "draft" } });
    expect(ShowcaseRowCopySchema.safeParse({ changes: {} }).success).toBe(false);
    expect(encodeOutput(showcaseDatasets.restoreRow, { rowId: "CMP-001", version: 2 })).toEqual({
      success: true,
      data: { rowId: "CMP-001", version: 2 },
      meta: {},
    });
  });
});
