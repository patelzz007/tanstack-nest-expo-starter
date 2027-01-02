import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { ZodError } from "zod";

import type { DatasetRow } from "../domain/showcase-dataset.js";
import { DatasetFolderError, FileDatasetRepository } from "./file-dataset-repository.js";

const SCENARIO = {
  id: "invoices",
  number: "27",
  title: "Invoices",
  catalogue: "advanced",
  entry: "DataTable",
  preset: "financial",
};
const FIELDS = [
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
    facetable: false,
    editable: true,
    options: null,
    groupable: false,
    measure: null,
  },
];

/** A dataset file with these parts replaced. */
function file(parts: Record<string, object | string | boolean> = {}): object {
  return {
    id: "invoices",
    scenario: SCENARIO,
    rowId: "id",
    fingerprint: "0badc0de",
    generated: false,
    fields: FIELDS,
    columns: [{ id: "amount", header: "Amount", renderer: "currency" }],
    workbook: null,
    variants: [
      {
        id: "invoices",
        size: 3,
        kpis: [{ id: "count", value: { current: 3 }, source: { columnId: "amount", aggregation: "count" } }],
      },
      { id: "invoices-2", size: 2, kpis: [{ id: "note", value: { current: 2 } }] },
    ],
    rows: [
      { id: "INV-1", amount: 1 },
      { id: "INV-2", amount: 2 },
      { id: "INV-3", amount: 3 },
    ],
    ...parts,
  };
}

/** The rows a generator makes. */
function generated(size: number): DatasetRow[] {
  return Array.from({ length: size }, (_, index): DatasetRow => ({ id: `GEN-${String(index)}`, amount: index }));
}

describe("FileDatasetRepository", () => {
  let folder: string;

  /** A repository over a folder holding these files, by name. */
  const repositoryOf = async (files: Record<string, object>): Promise<FileDatasetRepository> => {
    folder = await mkdtemp(join(tmpdir(), "datasets-"));
    await writeFile(join(folder, "README.md"), "not a dataset");
    for (const [name, content] of Object.entries(files)) await writeFile(join(folder, name), JSON.stringify(content));
    return new FileDatasetRepository(pathToFileURL(`${folder}/`), new Map([["audit", generated]]));
  };

  afterEach(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  it("finds a dataset and each of its sizes by id, with their own key figures", async () => {
    const repository = await repositoryOf({ "invoices.json": file() });
    const whole = await repository.find("invoices");
    const two = await repository.find("invoices-2");

    expect(whole?.dataset.rows().map((row) => row["id"])).toEqual(["INV-1", "INV-2", "INV-3"]);
    expect(whole?.dataset.fields).toEqual(FIELDS);
    expect(whole?.presentation).toEqual({
      scenario: SCENARIO,
      columns: [{ id: "amount", header: "Amount", renderer: "currency" }],
      kpis: [
        {
          entry: { id: "count", value: { current: 3 }, source: { columnId: "amount", aggregation: "count" } },
          value: { current: 3 },
          source: { field: "amount", aggregation: "count", factor: 1, where: null },
        },
      ],
      workbook: null,
    });
    expect(two?.dataset.size).toBe(2);
    expect(two?.dataset.id).toBe("invoices-2");
    expect(two?.presentation.kpis).toEqual([
      { entry: { id: "note", value: { current: 2 } }, value: { current: 2 }, source: null },
    ]);
  });

  it("keeps a dataset, with its changes, once loaded, even when asked for twice at once", async () => {
    const repository = await repositoryOf({ "invoices.json": file() });
    const [first, second] = await Promise.all([repository.find("invoices"), repository.find("invoices")]);
    first?.dataset.change("INV-1", new Map([["amount", 9]]), null);

    expect(second).toBe(first);
    expect((await repository.find("invoices"))?.dataset.rows().at(0)?.["amount"]).toBe(9);
  });

  it("answers an id the folder does not hold with null", async () => {
    const repository = await repositoryOf({ "invoices.json": file() });

    expect(await repository.find("orders")).toBeNull();
  });

  it("makes a generated dataset's rows with its generator", async () => {
    const repository = await repositoryOf({
      "audit.json": file({ id: "audit", generated: true, rows: [], variants: [{ id: "audit", size: 4, kpis: [] }] }),
    });

    expect((await repository.find("audit"))?.dataset.rows().map((row) => row["id"])).toEqual([
      "GEN-0",
      "GEN-1",
      "GEN-2",
      "GEN-3",
    ]);
  });

  it("fails for a generated dataset no generator makes", async () => {
    const repository = await repositoryOf({
      "orders.json": file({ id: "orders", generated: true, rows: [], variants: [{ id: "orders", size: 4, kpis: [] }] }),
    });

    await expect(repository.find("orders")).rejects.toThrow(DatasetFolderError);
  });

  it("fails when two files serve one id", async () => {
    const repository = await repositoryOf({
      "a.json": file(),
      "b.json": file({
        id: "orders",
        variants: [
          { id: "orders", size: 1, kpis: [] },
          { id: "invoices", size: 1, kpis: [] },
        ],
      }),
    });

    await expect(repository.find("invoices")).rejects.toThrow(DatasetFolderError);
  });

  it.each([
    ["a first variant that is not the dataset", { variants: [{ id: "other", size: 1, kpis: [] }] }],
    ["a variant larger than the rows", { variants: [{ id: "invoices", size: 4, kpis: [] }] }],
    ["a fingerprint that is not a hash", { fingerprint: "nope" }],
  ])("refuses a file with %s", async (_, parts) => {
    const repository = await repositoryOf({ "invoices.json": file(parts) });

    await expect(repository.find("invoices")).rejects.toThrow(ZodError);
  });
});
