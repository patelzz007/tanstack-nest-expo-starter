import type { GridMatch, ShowcaseVisitTarget } from "@repo/contracts";

import { type DatasetField, type DatasetRow, ShowcaseDataset } from "../../domain/showcase-dataset.js";
import type { ShowcaseDatasetGrid, ShowcaseDatasetRepository, StoredShowcaseDataset } from "../ports/showcase-datasets.js";
import { DatasetMatchCountConflictError, DatasetNotAVisitPlanError, DatasetNotFoundError } from "../showcase-dataset-errors.js";
import { BookVisitsCommand, BookVisitsHandler } from "./book-visits.js";
import { ReleaseVisitsCommand, ReleaseVisitsHandler } from "./release-visits.js";

/** A field of the test plan. */
function field(name: string, kind: DatasetField["kind"], searchable = false): DatasetField {
  return {
    name,
    kind,
    nullable: false,
    sortable: true,
    searchable,
    facetable: false,
    editable: false,
    options: null,
    groupable: false,
    measure: kind === "number" ? { kind: "number" } : null,
  };
}

const PLAN_FIELDS: readonly DatasetField[] = [
  field("id", "text", true),
  field("town", "text", true),
  field("visitsDue", "number"),
  field("visit-2026-12-21", "text"),
  field("visit-2026-12-22", "text"),
  field("coverage", "number"),
  field("unbooked", "number"),
  field("missed", "number"),
];

/** A site with its two days. */
function site(id: string, town: string, first: string, second: string): DatasetRow {
  const covered = [first, second].filter((visit) => visit === "booked").length;
  const unbooked = [first, second].filter((visit) => visit === "unbooked").length;
  return {
    id,
    town,
    visitsDue: 2,
    "visit-2026-12-21": first,
    "visit-2026-12-22": second,
    coverage: covered * 50,
    unbooked,
    missed: 0,
  };
}

/** A repository of one visit plan of three sites, and of one dataset that is no plan. */
function repositoryOf(): { repository: ShowcaseDatasetRepository; plan: ShowcaseDataset } {
  const plan = new ShowcaseDataset({
    id: "visits",
    rowId: "id",
    fields: PLAN_FIELDS,
    rows: [
      site("S1", "Kuantan", "unbooked", "booked"),
      site("S2", "Kuantan", "unbooked", "unbooked"),
      site("S3", "Ipoh", "booked", "none"),
    ],
  });
  const other = new ShowcaseDataset({ id: "other", rowId: "id", fields: [field("id", "text")], rows: [{ id: "X" }] });
  const presentation: StoredShowcaseDataset["presentation"] = {
    scenario: { id: "visits", number: "9", title: "Visits", catalogue: "advanced", entry: "DataTable", preset: "matrix" },
    columns: [],
    kpis: [],
    workbook: null,
  };
  const stores = new Map<string, StoredShowcaseDataset>([
    ["visits", { dataset: plan, workbook: null, presentation }],
    ["other", { dataset: other, workbook: null, presentation }],
  ]);
  return { plan, repository: { find: async (id: string) => stores.get(id) ?? null } };
}

/** A grid whose search matches a site's town, the only read these commands make. */
const grid: Pick<ShowcaseDatasetGrid, "matchingIds"> = {
  matchingIds: (dataset: ShowcaseDataset, match: GridMatch): readonly string[] =>
    dataset
      .rows()
      .filter((row: DatasetRow): boolean => row["town"] === match.search)
      .map((row: DatasetRow): string => String(row["id"])),
};

const EVERY_KUANTAN: ShowcaseVisitTarget = {
  kind: "all-matching",
  match: { filter: null, search: "Kuantan" },
  excludedRowIds: [],
  count: 2,
};

describe("booking a visit plan's visits", () => {
  it("books the picked sites' visits to book, works their figures out again and names what it booked", async () => {
    const { repository, plan } = repositoryOf();
    const handler = new BookVisitsHandler(repository, grid);

    expect(await handler.execute(new BookVisitsCommand("visits", { kind: "rows", rowIds: ["S1", "S3", "S1", "S9"] }))).toEqual({
      visits: [{ rowId: "S1", day: "2026-12-21" }],
    });
    expect(plan.rows().at(0)).toMatchObject({ "visit-2026-12-21": "booked", coverage: 100, unbooked: 0 });
    expect(plan.versionOf("S1")).toBe(2);
    expect(plan.versionOf("S3")).toBe(1);
  });

  it("books every matching site but the excluded ones, at the count confirmed only", async () => {
    const { repository, plan } = repositoryOf();
    const handler = new BookVisitsHandler(repository, grid);

    await expect(handler.execute(new BookVisitsCommand("visits", { ...EVERY_KUANTAN, count: 3 }))).rejects.toEqual(
      new DatasetMatchCountConflictError(3, 2),
    );
    expect(plan.rows().at(1)).toMatchObject({ unbooked: 2 });
    expect(
      await handler.execute(new BookVisitsCommand("visits", { ...EVERY_KUANTAN, excludedRowIds: ["S1"], count: 1 })),
    ).toEqual({
      visits: [
        { rowId: "S2", day: "2026-12-21" },
        { rowId: "S2", day: "2026-12-22" },
      ],
    });
    expect(plan.rows().at(1)).toMatchObject({ coverage: 100, unbooked: 0 });
  });

  it("refuses a missing dataset and one that holds no visit plan", async () => {
    const { repository } = repositoryOf();
    const handler = new BookVisitsHandler(repository, grid);

    await expect(handler.execute(new BookVisitsCommand("missing", { kind: "rows", rowIds: [] }))).rejects.toThrow(
      DatasetNotFoundError,
    );
    await expect(handler.execute(new BookVisitsCommand("other", { kind: "rows", rowIds: ["X"] }))).rejects.toThrow(
      DatasetNotAVisitPlanError,
    );
  });
});

describe("releasing booked visits", () => {
  it("puts each named visit that is still booked back to book, by site, and counts them", async () => {
    const { repository, plan } = repositoryOf();
    const handler = new ReleaseVisitsHandler(repository);
    const visits = [
      { rowId: "S1", day: "2026-12-22" },
      { rowId: "S3", day: "2026-12-21" },
      { rowId: "S3", day: "2026-12-22" },
      { rowId: "S2", day: "2026-12-21" },
    ];

    expect(await handler.execute(new ReleaseVisitsCommand("visits", visits))).toEqual({ released: 2 });
    expect(plan.rows().map((row) => [row["id"], row["coverage"], row["unbooked"]])).toEqual([
      ["S1", 0, 2],
      ["S2", 0, 2],
      ["S3", 0, 1],
    ]);
    expect(plan.versionOf("S2")).toBe(1);
    await expect(handler.execute(new ReleaseVisitsCommand("other", visits))).rejects.toThrow(DatasetNotAVisitPlanError);
  });
});
