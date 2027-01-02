import type {
  GridAnalyticsRequest,
  GridAnalyticsResult,
  GridExportRequest,
  GridFacetRequest,
  GridFileExportRequest,
  GridFacets,
  GridMatch,
  GridPage,
  GridQuery,
  ShowcaseRowVersion,
} from "@repo/contracts";

import { DatasetWorkbook } from "../domain/dataset-workbook.js";
import { type DatasetField, type DatasetRow, ShowcaseDataset } from "../domain/showcase-dataset.js";
import { AddDatasetRowCommand, AddDatasetRowHandler } from "./commands/add-dataset-row.js";
import { ChangeDatasetRowCommand, ChangeDatasetRowHandler } from "./commands/change-dataset-row.js";
import { ChangeMatchingRowsCommand, ChangeMatchingRowsHandler } from "./commands/change-matching-rows.js";
import { ChangeWorkbookCellsCommand, ChangeWorkbookCellsHandler } from "./commands/change-workbook-cells.js";
import { CopyDatasetRowCommand, CopyDatasetRowHandler } from "./commands/copy-dataset-row.js";
import { MoveDatasetRowCommand, MoveDatasetRowHandler } from "./commands/move-dataset-row.js";
import { RemoveDatasetRowCommand, RemoveDatasetRowHandler } from "./commands/remove-dataset-row.js";
import { RestoreDatasetRowCommand, RestoreDatasetRowHandler } from "./commands/restore-dataset-row.js";
import type {
  DatasetExportSheet,
  DatasetFileOptions,
  DatasetFileWriter,
  ShowcaseDatasetGrid,
  ShowcaseDatasetRepository,
  StoredShowcaseDataset,
} from "./ports/showcase-datasets.js";
import { AnalyseDatasetHandler, AnalyseDatasetQuery } from "./queries/analyse-dataset.js";
import { CountDatasetFacetsHandler, CountDatasetFacetsQuery } from "./queries/count-dataset-facets.js";
import { ExportDatasetHandler, ExportDatasetQuery } from "./queries/export-dataset.js";
import { GetDatasetMetaHandler, GetDatasetMetaQuery } from "./queries/get-dataset-meta.js";
import { PreviewImportHandler, PreviewImportQuery } from "./queries/preview-import.js";
import { ReadDatasetPageHandler, ReadDatasetPageQuery } from "./queries/read-dataset-page.js";
import { ReadWorkbookSheetHandler, ReadWorkbookSheetQuery } from "./queries/read-workbook-sheet.js";
import {
  DatasetChangeRejectedError,
  DatasetMatchCountConflictError,
  DatasetMoveRejectedError,
  DatasetNotAnSloSetError,
  DatasetNotFoundError,
  DatasetNotOrderedError,
  DatasetRowConflictError,
  DatasetRowNotFoundError,
  DatasetPlaceRejectedError,
  DatasetSheetNotFoundError,
  DatasetRowRejectedError,
} from "./showcase-dataset-errors.js";

const FIELDS: readonly DatasetField[] = [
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
    name: "amount",
    kind: "number",
    nullable: false,
    sortable: true,
    searchable: false,
    facetable: true,
    editable: true,
    options: null,
    groupable: false,
    measure: { kind: "number" },
  },
  {
    name: "risk",
    kind: "text",
    nullable: false,
    sortable: true,
    searchable: true,
    facetable: true,
    editable: false,
    options: ["low", "high"],
    groupable: true,
    measure: null,
  },
];

const QUERY: GridQuery = {
  sorting: [],
  filter: null,
  search: "",
  pagination: { kind: "offset", pageIndex: 0, pageSize: 5 },
  grouping: [],
};
const FACETS: GridFacetRequest = { match: { filter: null, search: "" }, fields: ["amount"] };
const EXPORT: GridFileExportRequest = {
  sorting: [],
  filter: null,
  search: "",
  columns: [{ field: "amount", header: "Amount" }],
  timeZone: "UTC",
  format: "xlsx",
  title: "Invoices",
};

/** A file writer that writes the headings and texts as chunks, and names what it was asked for. */
const files: DatasetFileWriter = {
  write: (sheet: DatasetExportSheet, options: DatasetFileOptions) =>
    Promise.resolve({
      mediaType: options.format,
      fileName: `${options.title} in ${options.timeZone}`,
      content: {
        kind: "text",
        chunks: [
          ...sheet.columns.map((column) => column.header),
          ...[...sheet.rows].flatMap((row) => row.map((cell) => cell.text)),
        ],
      },
    }),
};

const ANALYTICS: GridAnalyticsRequest = {
  kind: "pivot",
  match: { filter: null, search: "" },
  groupBy: [],
  pivotBy: [],
  measures: [{ id: "amount", field: "amount", aggregations: [{ aggregator: "sum" }] }],
  totals: { subtotals: false, grand: true },
  maxGroups: 10,
};

/** A repository holding one dataset of two rows. */
function repositoryOf(
  orderField: string | null = null,
  workbook: DatasetWorkbook | null = null,
): {
  repository: ShowcaseDatasetRepository;
  stored: StoredShowcaseDataset;
} {
  const stored: StoredShowcaseDataset = {
    dataset: new ShowcaseDataset({
      id: "invoices",
      rowId: "id",
      orderField,
      fields: [...FIELDS],
      rows: [
        { id: "A", amount: 1 },
        { id: "B", amount: 2 },
      ],
    }),
    workbook,
    presentation: {
      scenario: {
        id: "invoices",
        number: "27",
        title: "Invoices",
        catalogue: "advanced",
        entry: "DataTable",
        preset: "financial",
      },
      columns: [],
      kpis: [
        { entry: { id: "note", value: { current: 7 } }, value: { current: 7 }, source: null },
        {
          entry: { id: "total", value: { current: 0, previous: 2 } },
          value: { current: 0, previous: 2 },
          source: { field: "amount", aggregation: "sum", factor: 10, where: null },
        },
        {
          entry: { id: "big", value: { current: 0 } },
          value: { current: 0 },
          source: {
            field: "id",
            aggregation: "count",
            factor: 1,
            where: {
              kind: "group",
              combinator: "and",
              children: [{ kind: "condition", field: "amount", operator: "gte", value: 2 }],
            },
          },
        },
      ],
      workbook: null,
    },
  };
  return { stored, repository: { find: async (id: string) => (id === "invoices" ? stored : null) } };
}

/** A grid that answers what it was asked, so a test sees that the handler passed it on. */
const grid: ShowcaseDatasetGrid = {
  page: (dataset: ShowcaseDataset, query: GridQuery): GridPage<DatasetRow> => ({
    rows: [...dataset.rows()],
    total: query.pagination.kind === "offset" ? query.pagination.pageSize : 0,
    nextCursor: null,
  }),
  facets: (dataset: ShowcaseDataset, request: GridFacetRequest): GridFacets => ({
    facets: request.fields.map((field) => ({ field, values: [], otherCount: dataset.size })),
  }),
  analytics: (dataset: ShowcaseDataset, request: GridAnalyticsRequest): GridAnalyticsResult<DatasetRow> => ({
    kind: "pivot",
    groups: [],
    total: null,
    truncated: { hiddenGroups: request.kind === "pivot" ? request.maxGroups : 0, hiddenRows: dataset.size },
  }),
  exportSheet: (dataset: ShowcaseDataset, request: GridExportRequest): DatasetExportSheet => ({
    columns: request.columns.map(({ header }) => ({ header, kind: "text", currency: null })),
    rows: [[{ text: dataset.id, value: dataset.id }]],
  }),
  // Every row when the search is empty, else the row whose id is the search.
  matchingIds: (dataset: ShowcaseDataset, match: GridMatch): readonly string[] =>
    dataset
      .rows()
      .map((row: DatasetRow): string => String(row.id))
      .filter((id: string): boolean => match.search === "" || id === match.search),
};

describe("the showcase datasets' queries", () => {
  it("read a page, count facets and export the dataset named, through the grid", async () => {
    const { repository } = repositoryOf();

    expect(await new ReadDatasetPageHandler(repository, grid).execute(new ReadDatasetPageQuery("invoices", QUERY))).toEqual({
      rows: [
        { id: "A", amount: 1 },
        { id: "B", amount: 2 },
      ],
      total: 5,
      nextCursor: null,
    });
    expect(
      await new CountDatasetFacetsHandler(repository, grid).execute(new CountDatasetFacetsQuery("invoices", FACETS)),
    ).toEqual({
      facets: [{ field: "amount", values: [], otherCount: 2 }],
    });
    expect(await new AnalyseDatasetHandler(repository, grid).execute(new AnalyseDatasetQuery("invoices", ANALYTICS))).toEqual({
      kind: "pivot",
      groups: [],
      total: null,
      truncated: { hiddenGroups: 10, hiddenRows: 2 },
    });
    expect(await new ExportDatasetHandler(repository, grid, files).execute(new ExportDatasetQuery("invoices", EXPORT))).toEqual({
      mediaType: "xlsx",
      fileName: "Invoices in UTC",
      content: { kind: "text", chunks: ["Amount", "invoices"] },
    });
  });

  it("preview pasted lines, checked as added rows, and page them through the grid", async () => {
    const { repository, stored } = repositoryOf();
    // The grid pages the lines: here it answers line 3, and a row the preview does not hold, which is left out.
    const paging: ShowcaseDatasetGrid = {
      ...grid,
      page: (): GridPage<DatasetRow> => ({ rows: [{ id: "line-3" }, { id: "gone" }], total: 2, nextCursor: null }),
    };
    const text = "amount,risk\n5,low\nmany,high";

    expect(
      await new PreviewImportHandler(repository, paging).execute(new PreviewImportQuery("invoices", text, null, QUERY)),
    ).toEqual({
      headings: ["amount", "risk"],
      mapping: ["amount", "risk"],
      lineCount: 2,
      ready: [{ amount: 5, risk: "low" }],
      page: {
        rows: [
          { id: "line-3", line: 3, cells: ["many", "high"], problem: { field: "amount", message: "This field takes a number" } },
        ],
        total: 2,
        nextCursor: null,
      },
    });
    expect(
      (
        await new PreviewImportHandler(repository, grid).execute(new PreviewImportQuery("invoices", text, [null, "risk"], QUERY))
      ).page.rows.map((line) => line.problem?.field ?? null),
    ).toEqual(["amount", "amount"]);
    // Nothing is stored.
    expect(stored.dataset.size).toBe(2);
    // A list field's values go as lists.
    const tags = new ShowcaseDataset({
      id: "tags",
      rowId: "id",
      fields: FIELDS.map((one: DatasetField): DatasetField =>
        one.name === "risk" ? { ...one, name: "tags", kind: "multi", options: null } : one,
      ),
      rows: [],
    });
    const tagged: ShowcaseDatasetRepository = {
      find: async () => ({ dataset: tags, workbook: null, presentation: stored.presentation }),
    };
    expect(
      (await new PreviewImportHandler(tagged, grid).execute(new PreviewImportQuery("tags", "amount,tags\n1,a;b", null, QUERY)))
        .ready,
    ).toEqual([{ amount: 1, tags: ["a", "b"] }]);
    await expect(
      new PreviewImportHandler(repository, grid).execute(new PreviewImportQuery("missing", text, null, QUERY)),
    ).rejects.toThrow(DatasetNotFoundError);
  });

  it("describe the dataset with its rows counted and its key figures worked out as they are now", async () => {
    const { repository, stored } = repositoryOf();
    // A filter keeps row B alone; the rows are found by the grid, as for any match.
    const filtering: ShowcaseDatasetGrid = {
      ...grid,
      matchingIds: (dataset: ShowcaseDataset, match: GridMatch): readonly string[] =>
        match.filter === null ? grid.matchingIds(dataset, match) : ["B"],
    };
    const describe = new GetDatasetMetaHandler(repository, filtering);

    expect(await describe.execute(new GetDatasetMetaQuery("invoices"))).toEqual({
      id: "invoices",
      rowId: "id",
      total: 2,
      fields: FIELDS,
      scenario: stored.presentation.scenario,
      columns: [],
      workbook: null,
      kpis: [
        { id: "note", value: { current: 7 } },
        { id: "total", value: { current: 30, previous: 2 } },
        { id: "big", value: { current: 1 } },
      ],
    });
    stored.dataset.change("A", new Map([["amount", 5]]), null);
    expect((await describe.execute(new GetDatasetMetaQuery("invoices"))).kpis.slice(1)).toEqual([
      { id: "total", value: { current: 70, previous: 2 } },
      { id: "big", value: { current: 1 } },
    ]);
  });

  it.each([
    [
      "the page",
      (repository: ShowcaseDatasetRepository) =>
        new ReadDatasetPageHandler(repository, grid).execute(new ReadDatasetPageQuery("x", QUERY)),
    ],
    [
      "the facets",
      (repository: ShowcaseDatasetRepository) =>
        new CountDatasetFacetsHandler(repository, grid).execute(new CountDatasetFacetsQuery("x", FACETS)),
    ],
    [
      "the export",
      (repository: ShowcaseDatasetRepository) =>
        new ExportDatasetHandler(repository, grid, files).execute(new ExportDatasetQuery("x", EXPORT)),
    ],
    [
      "the description",
      (repository: ShowcaseDatasetRepository) =>
        new GetDatasetMetaHandler(repository, grid).execute(new GetDatasetMetaQuery("x")),
    ],
  ])("fail for %s of a dataset that does not exist", async (_, run) => {
    await expect(run(repositoryOf().repository)).rejects.toThrow(DatasetNotFoundError);
  });
});

/** Sends a change of row `rowId`. */
const change = (
  repository: ShowcaseDatasetRepository,
  rowId: string,
  changes: [string, number | string][],
  version: number | null,
): Promise<ShowcaseRowVersion> =>
  new ChangeDatasetRowHandler(repository).execute(new ChangeDatasetRowCommand("invoices", rowId, new Map(changes), version));

describe("changing a row of a dataset", () => {
  it("answers the row's new version, and the grid reads the change", async () => {
    const { repository, stored } = repositoryOf();

    expect(await change(repository, "A", [["amount", 5]], 1)).toEqual({ rowId: "A", version: 2 });
    expect(stored.dataset.rows().at(0)).toEqual({ id: "A", amount: 5 });
  });

  it("fails for a row that does not exist, a row that moved on, and a field that is refused", async () => {
    const { repository } = repositoryOf();
    await change(repository, "A", [["amount", 5]], null);

    await expect(change(repository, "Z", [["amount", 5]], null)).rejects.toThrow(DatasetRowNotFoundError);
    await expect(change(repository, "A", [["amount", 6]], 1)).rejects.toEqual(new DatasetRowConflictError(2));
    await expect(change(repository, "A", [["amount", "six"]], null)).rejects.toEqual(
      new DatasetChangeRejectedError(new Map([["amount", "This field takes a number"]])),
    );
  });

  it("fails for a dataset that does not exist", async () => {
    await expect(
      new ChangeDatasetRowHandler(repositoryOf().repository).execute(new ChangeDatasetRowCommand("x", "A", new Map(), null)),
    ).rejects.toThrow(DatasetNotFoundError);
  });
});

describe("adding, removing and changing all matching rows", () => {
  it("adds a row with an id the dataset makes, and the grid reads it", async () => {
    const { repository, stored } = repositoryOf();
    const handler = new AddDatasetRowHandler(repository);

    expect(
      await handler.execute(
        new AddDatasetRowCommand(
          "invoices",
          new Map<string, number | string>([
            ["amount", 7],
            ["risk", "low"],
          ]),
        ),
      ),
    ).toEqual({ rowId: "added-1", version: 1 });
    expect(stored.dataset.rows().at(-1)).toEqual({ id: "added-1", amount: 7, risk: "low" });
    await expect(handler.execute(new AddDatasetRowCommand("invoices", new Map([["amount", 7]])))).rejects.toEqual(
      new DatasetRowRejectedError(new Map([["risk", "This field cannot be empty"]])),
    );
    await expect(handler.execute(new AddDatasetRowCommand("x", new Map()))).rejects.toThrow(DatasetNotFoundError);
    const first = new Map<string, number | string>([
      ["amount", 8],
      ["risk", "low"],
    ]);
    expect(await handler.execute(new AddDatasetRowCommand("invoices", first, null))).toEqual({ rowId: "added-2", version: 1 });
    expect(stored.dataset.rows().at(0)).toEqual({ id: "added-2", amount: 8, risk: "low" });
    await expect(handler.execute(new AddDatasetRowCommand("invoices", first, "Z"))).rejects.toEqual(
      new DatasetPlaceRejectedError("No row has this id"),
    );
  });

  it("removes a row at the version the remover saw", async () => {
    const { repository, stored } = repositoryOf();
    const handler = new RemoveDatasetRowHandler(repository);
    await change(repository, "A", [["amount", 5]], null);

    await expect(handler.execute(new RemoveDatasetRowCommand("invoices", "A", 1))).rejects.toEqual(
      new DatasetRowConflictError(2),
    );
    expect(await handler.execute(new RemoveDatasetRowCommand("invoices", "A", 2))).toEqual({ rowId: "A" });
    expect(stored.dataset.rows()).toEqual([{ id: "B", amount: 2 }]);
    await expect(handler.execute(new RemoveDatasetRowCommand("invoices", "A", null))).rejects.toThrow(DatasetRowNotFoundError);
    await expect(handler.execute(new RemoveDatasetRowCommand("x", "A", null))).rejects.toThrow(DatasetNotFoundError);
  });

  it("copies a row with its changes, restores a removed one, and refuses a missing or refused one", async () => {
    const { repository, stored } = repositoryOf();
    const copy = new CopyDatasetRowHandler(repository);
    const restore = new RestoreDatasetRowHandler(repository);

    expect(await copy.execute(new CopyDatasetRowCommand("invoices", "A", new Map([["amount", 7]])))).toEqual({
      rowId: "added-1",
      version: 1,
    });
    await expect(copy.execute(new CopyDatasetRowCommand("invoices", "Z", new Map()))).rejects.toThrow(DatasetRowNotFoundError);
    await expect(copy.execute(new CopyDatasetRowCommand("invoices", "A", new Map(), "Z"))).rejects.toEqual(
      new DatasetPlaceRejectedError("No row has this id"),
    );
    await expect(copy.execute(new CopyDatasetRowCommand("invoices", "A", new Map([["risk", "none"]])))).rejects.toEqual(
      new DatasetChangeRejectedError(new Map([["risk", "This field takes one of its choices"]])),
    );
    await new RemoveDatasetRowHandler(repository).execute(new RemoveDatasetRowCommand("invoices", "A", null));
    expect(await restore.execute(new RestoreDatasetRowCommand("invoices", "A"))).toEqual({ rowId: "A", version: 2 });
    expect(stored.dataset.rows().map((row) => row["id"])).toEqual(["A", "B", "added-1"]);
    await expect(restore.execute(new RestoreDatasetRowCommand("invoices", "A"))).rejects.toThrow(DatasetRowNotFoundError);
  });

  it("moves a row in the manual order, and refuses a missing row, a stale version, a bad place and an unordered dataset", async () => {
    const { repository, stored } = repositoryOf("amount");
    const move = new MoveDatasetRowHandler(repository);

    expect(await move.execute(new MoveDatasetRowCommand("invoices", "B", "A", 1))).toEqual({ rowId: "B", version: 2 });
    expect(stored.dataset.rows().map((row) => [row["id"], row["amount"]])).toEqual([
      ["A", 2],
      ["B", 1],
    ]);
    await expect(move.execute(new MoveDatasetRowCommand("invoices", "Z", null, null))).rejects.toThrow(DatasetRowNotFoundError);
    await expect(move.execute(new MoveDatasetRowCommand("invoices", "B", null, 1))).rejects.toEqual(
      new DatasetRowConflictError(2),
    );
    await expect(move.execute(new MoveDatasetRowCommand("invoices", "B", "Z", null))).rejects.toEqual(
      new DatasetMoveRejectedError("No row has this id"),
    );
    await expect(move.execute(new MoveDatasetRowCommand("x", "B", null, null))).rejects.toThrow(DatasetNotFoundError);
    await expect(
      new MoveDatasetRowHandler(repositoryOf().repository).execute(new MoveDatasetRowCommand("invoices", "A", null, null)),
    ).rejects.toThrow(DatasetNotOrderedError);
  });

  it("changes every row the grid matches, and answers how many", async () => {
    const { repository, stored } = repositoryOf();
    const handler = new ChangeMatchingRowsHandler(repository, grid);

    expect(
      await handler.execute(new ChangeMatchingRowsCommand("invoices", { filter: null, search: "" }, new Map([["amount", 9]]))),
    ).toEqual({ changed: 2 });
    expect(
      await handler.execute(new ChangeMatchingRowsCommand("invoices", { filter: null, search: "B" }, new Map([["amount", 3]]))),
    ).toEqual({ changed: 1 });
    expect(stored.dataset.rows()).toEqual([
      { id: "A", amount: 9 },
      { id: "B", amount: 3 },
    ]);
    await expect(
      handler.execute(new ChangeMatchingRowsCommand("invoices", { filter: null, search: "" }, new Map([["risk", "high"]]))),
    ).rejects.toEqual(new DatasetChangeRejectedError(new Map([["risk", "This field cannot be changed"]])));
    await expect(
      handler.execute(new ChangeMatchingRowsCommand("x", { filter: null, search: "" }, new Map([["amount", 1]]))),
    ).rejects.toThrow(DatasetNotFoundError);
  });

  it("changes nothing, as a conflict, when the rows the person confirmed are another number now", async () => {
    const { repository, stored } = repositoryOf();
    const handler = new ChangeMatchingRowsHandler(repository, grid);
    const every = { filter: null, search: "" };

    await expect(
      handler.execute(new ChangeMatchingRowsCommand("invoices", every, new Map([["amount", 4]]), { match: every, count: 3 })),
    ).rejects.toEqual(new DatasetMatchCountConflictError(3, 2));
    expect(stored.dataset.rows()).toEqual([
      { id: "A", amount: 1 },
      { id: "B", amount: 2 },
    ]);
    expect(
      await handler.execute(
        new ChangeMatchingRowsCommand("invoices", { filter: null, search: "B" }, new Map([["amount", 4]]), {
          match: every,
          count: 2,
        }),
      ),
    ).toEqual({ changed: 1 });
  });
});

/** The SLO fields' shared allow-list entry: sortable text, not searched, not changed. */
const SLO_FIELD_BASE: DatasetField = {
  name: "",
  kind: "text",
  nullable: false,
  sortable: true,
  searchable: false,
  facetable: false,
  editable: false,
  options: null,
  groupable: false,
  measure: null,
};

/** A workbook of one sheet of two rows. */
function quoteWorkbook(): DatasetWorkbook {
  return new DatasetWorkbook({
    sheets: [{ id: "quote", name: "Quote", rowIds: ["q-1", "q-2"], columnIds: ["total"] }],
    cells: [{ cell: { sheetId: "quote", rowId: "q-1", columnId: "total" }, input: { kind: "formula", text: "=1+1" } }],
    names: [],
    checks: [],
  });
}

describe("a workbook's sheets (D22)", () => {
  it("reads a sheet's page through the grid and describes the workbook as its saves left it", async () => {
    const { repository } = repositoryOf(null, quoteWorkbook());
    const read = new ReadWorkbookSheetHandler(repository, grid);

    expect(await read.execute(new ReadWorkbookSheetQuery("invoices", "quote", QUERY))).toEqual({
      rows: [
        { id: "q-1", total: "=1+1" },
        { id: "q-2", total: null },
      ],
      total: 5,
      nextCursor: null,
    });
    const saved = new ChangeWorkbookCellsHandler(repository);
    expect(
      await saved.execute(new ChangeWorkbookCellsCommand("invoices", "quote", [{ rowId: "q-2", columnId: "total", value: 3 }])),
    ).toEqual({
      changed: 1,
    });
    const meta = await new GetDatasetMetaHandler(repository, grid).execute(new GetDatasetMetaQuery("invoices"));
    expect(meta.workbook).toMatchObject({ cells: [{ input: { kind: "formula" } }, { input: { kind: "number", value: 3 } }] });
  });

  it("fails for a missing sheet or workbook, and a cell off the sheet", async () => {
    const { repository } = repositoryOf(null, quoteWorkbook());
    const { repository: plain } = repositoryOf();

    await expect(
      new ReadWorkbookSheetHandler(repository, grid).execute(new ReadWorkbookSheetQuery("invoices", "gone", QUERY)),
    ).rejects.toThrow(DatasetSheetNotFoundError);
    await expect(
      new ReadWorkbookSheetHandler(plain, grid).execute(new ReadWorkbookSheetQuery("invoices", "quote", QUERY)),
    ).rejects.toThrow(DatasetSheetNotFoundError);
    await expect(
      new ChangeWorkbookCellsHandler(plain).execute(new ChangeWorkbookCellsCommand("invoices", "quote", [])),
    ).rejects.toThrow(DatasetSheetNotFoundError);
    await expect(
      new ChangeWorkbookCellsHandler(repository).execute(new ChangeWorkbookCellsCommand("invoices", "gone", [])),
    ).rejects.toThrow(DatasetSheetNotFoundError);
    await expect(
      new ChangeWorkbookCellsHandler(repository).execute(
        new ChangeWorkbookCellsCommand("invoices", "quote", [{ rowId: "q-9", columnId: "total", value: 1 }]),
      ),
    ).rejects.toThrow('The sheet has no cell in row "q-9", column "total"');
  });
});

describe("reading a set of SLOs under a what-if (D4)", () => {
  const sloFields: readonly DatasetField[] = ["objective", "window", "dailyLevels", "level", "budgetLeft", "state"].map(
    (name: string): DatasetField => ({ ...SLO_FIELD_BASE, name }),
  );
  const slo: DatasetRow = {
    id: "SLO-001",
    objective: 99.5,
    window: "90d",
    dailyLevels: [99, 99, 100],
    level: 99.9,
    budgetLeft: 80,
    state: "healthy",
  };
  const slos = new ShowcaseDataset({ id: "slos", rowId: "id", fields: [...FIELDS, ...sloFields], rows: [slo] });
  const stored: StoredShowcaseDataset = { ...repositoryOf().stored, dataset: slos };
  const repository: ShowcaseDatasetRepository = {
    find: async (id: string) => (id === "slos" ? stored : repositoryOf().stored),
  };

  it("measures each SLO again under the what-if before the grid reads the page or the analytics, and stores nothing", async () => {
    const whatIf = { objective: 99, window: "7d" };
    const page = await new ReadDatasetPageHandler(repository, grid).execute(new ReadDatasetPageQuery("slos", QUERY, whatIf));
    expect(page.rows).toEqual([{ ...slo, objective: 99, window: "7d", level: 99.333, budgetLeft: 33.3, state: "healthy" }]);
    const seen: ShowcaseDataset[] = [];
    const watching: ShowcaseDatasetGrid = {
      ...grid,
      analytics: (dataset: ShowcaseDataset, request: GridAnalyticsRequest): GridAnalyticsResult<DatasetRow> => {
        seen.push(dataset);
        return grid.analytics(dataset, request);
      },
    };
    await new AnalyseDatasetHandler(repository, watching).execute(new AnalyseDatasetQuery("slos", ANALYTICS, whatIf));
    expect(seen.at(0)?.rows()).toEqual(page.rows);
    expect(slos.rows()).toEqual([slo]);
    expect((await new ReadDatasetPageHandler(repository, grid).execute(new ReadDatasetPageQuery("slos", QUERY))).rows).toEqual([
      slo,
    ]);
  });

  it("refuses a what-if for a dataset that holds no SLOs", async () => {
    const whatIf = { objective: null, window: "7d" };
    await expect(
      new ReadDatasetPageHandler(repository, grid).execute(new ReadDatasetPageQuery("invoices", QUERY, whatIf)),
    ).rejects.toBeInstanceOf(DatasetNotAnSloSetError);
    await expect(
      new AnalyseDatasetHandler(repository, grid).execute(new AnalyseDatasetQuery("invoices", ANALYTICS, whatIf)),
    ).rejects.toBeInstanceOf(DatasetNotAnSloSetError);
  });
});
