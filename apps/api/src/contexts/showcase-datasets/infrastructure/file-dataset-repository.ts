// The showcase datasets, read from their files (`../data/*.json`) the first time one is asked for and kept in memory
// with the changes made to them until the API stops (ADR-0016: in-memory storage; a restart brings the stored rows
// back). A dataset whose rows are too many for a file names a seeded generator instead, the second adapter behind the
// same port. Which files exist is read once, so a request's id only ever picks a dataset the folder already holds.
import { GridFieldSchema, GridFilterGroupSchema } from "@repo/contracts";
import { ShowcaseWorkbookSchema } from "@repo/contracts/showcase";
import { z } from "zod";

import type {
  ShowcaseDatasetRepository,
  StoredKeyFigure,
  StoredShowcaseDataset,
} from "../application/ports/showcase-datasets.js";
import { contactGuard, isContactSet } from "../domain/contact-rules.js";
import { DatasetWorkbook } from "../domain/dataset-workbook.js";
import { inventoryAfterWrite, isInventorySet } from "../domain/inventory-recount.js";
import { isPurchaseLineSet, purchaseApproval } from "../domain/purchase-approval.js";
import { isScoreTree, scoreAfterWrite, scoreRollUp } from "../domain/score-roll-up.js";
import {
  type DatasetDefinition,
  type DatasetField,
  type DatasetRow,
  type DatasetWriteGuard,
  type DatasetWriteRule,
  ShowcaseDataset,
} from "../domain/showcase-dataset.js";
import { isSloSet, sloAfterWrite } from "../domain/slo-measure.js";
import { isProductLineSet, isStockAllocationSet, productLineGuard, stockAllocationGuard } from "../domain/stock-rules.js";
import { type DatasetFile, listDatasetFiles, readDatasetFile } from "./dataset-file.js";

/** A stored key figure's JSON, by key. */
const KeyFigureEntrySchema = z.record(z.string(), z.json());

/**
 * What the API reads of a key figure: its value, and what it sums up, when it does (`where` and `factor` are the
 * API's: the rows counted, such as the high risks, and a multiplier, such as 12 for a year of a monthly figure).
 */
const KeyFigureRuleSchema = z.object({
  value: KeyFigureEntrySchema,
  source: z
    .object({
      columnId: GridFieldSchema,
      aggregation: z.enum(["sum", "count", "average", "min", "max"]),
      where: GridFilterGroupSchema.optional(),
      factor: z.number().positive().optional(),
    })
    .optional(),
});

/** A key figure as the file stores it, read for the API: a figure that does not parse stops the dataset loading. */
function storedKeyFigure(kpi: z.core.util.JSONType): StoredKeyFigure {
  const { value, source } = KeyFigureRuleSchema.parse(kpi);
  return {
    entry: KeyFigureEntrySchema.parse(kpi),
    value,
    source:
      source === undefined
        ? null
        : { field: source.columnId, aggregation: source.aggregation, factor: source.factor ?? 1, where: source.where ?? null },
  };
}

/** A file's workbook, read with the contracts' schema, whose cells a sheet's save sets; `null` when it has none. */
function workbookOf(json: DatasetFile["workbook"]): DatasetWorkbook | null {
  return json === null ? null : new DatasetWorkbook(ShowcaseWorkbookSchema.parse(json));
}

/** The seeded generators by dataset id: the first `size` rows of the dataset. */
export type DatasetGenerators = ReadonlyMap<string, (size: number) => DatasetRow[]>;

/** One dataset the folder holds: its file and the variant it serves. */
interface DatasetEntry {
  readonly file: DatasetFile;
  readonly variant: DatasetFile["variants"][number];
}

/** The write guard of a dataset, by what its fields make it: purchase lines, product lines, stock allocations, contacts, or none. */
function guardOf(fields: readonly DatasetField[]): DatasetWriteGuard | null {
  if (isPurchaseLineSet(fields)) return purchaseApproval;
  if (isProductLineSet(fields)) return productLineGuard;
  if (isStockAllocationSet(fields)) return stockAllocationGuard;
  return isContactSet(fields) ? contactGuard : null;
}

/** The write rule of a dataset, by what its fields make it: a set of SLOs, stock lines, a scorecard tree, or none. */
function afterWriteOf(fields: readonly DatasetField[], scored: boolean): DatasetWriteRule | null {
  if (isSloSet(fields)) return sloAfterWrite;
  if (isInventorySet(fields)) return inventoryAfterWrite;
  return scored ? scoreAfterWrite : null;
}

/**
 * The domain rules of a dataset, by what its fields make it: a set of SLOs, of stock lines, of purchase lines, of
 * product lines or of stock allocations, or a scorecard tree.
 */
function rulesOf(file: DatasetFile): Pick<DatasetDefinition, "afterWrite" | "guard" | "rollUp"> {
  const parentField = file.parentField ?? null;
  const rollUp = parentField === null || !isScoreTree(file.fields) ? null : scoreRollUp(parentField, file.rowId);
  return {
    afterWrite: afterWriteOf(file.fields, rollUp !== null),
    guard: guardOf(file.fields),
    rollUp,
  };
}

/** A file that names a generator no adapter has, or two datasets with one id: a mistake in the data. */
export class DatasetFolderError extends Error {
  public override readonly name: string = "DatasetFolderError";
}

/** The datasets of a folder of files, loaded when first asked for. */
export class FileDatasetRepository implements ShowcaseDatasetRepository {
  private index: Promise<ReadonlyMap<string, DatasetEntry>> | null = null;
  private readonly loaded = new Map<string, StoredShowcaseDataset>();

  public constructor(
    private readonly folder: URL,
    private readonly generators: DatasetGenerators,
  ) {}

  /** The dataset with this id, or `null` when the folder has none. */
  public async find(id: string): Promise<StoredShowcaseDataset | null> {
    const held = this.loaded.get(id);
    if (held !== undefined) return held;
    const entry = (await this.entries()).get(id);
    if (entry === undefined) return null;
    const stored = this.loaded.get(id) ?? this.build(entry);
    this.loaded.set(id, stored);
    return stored;
  }

  /** Every dataset of the folder by id, read once. */
  private entries(): Promise<ReadonlyMap<string, DatasetEntry>> {
    this.index ??= this.readIndex();
    return this.index;
  }

  /** Reads every file of the folder and lists its variants. */
  private async readIndex(): Promise<ReadonlyMap<string, DatasetEntry>> {
    const files = await Promise.all((await listDatasetFiles(this.folder)).map(readDatasetFile));
    const entries = new Map<string, DatasetEntry>();
    for (const file of files) {
      for (const variant of file.variants) {
        if (entries.has(variant.id)) throw new DatasetFolderError(`Two datasets are called ${variant.id}`);
        entries.set(variant.id, { file, variant });
      }
    }
    return entries;
  }

  /** The first `size` rows of a generated dataset. Fails when no generator makes it. */
  private generate(id: string, size: number): DatasetRow[] {
    const generate = this.generators.get(id);
    if (generate === undefined) throw new DatasetFolderError(`No generator makes ${id}`);
    return generate(size);
  }

  /** The dataset of one variant, with its rows. */
  private build({ file, variant }: DatasetEntry): StoredShowcaseDataset {
    const rows = file.generated ? this.generate(file.id, variant.size) : file.rows.slice(0, variant.size);
    return {
      dataset: new ShowcaseDataset({
        id: variant.id,
        rowId: file.rowId,
        parentField: file.parentField ?? null,
        orderField: file.orderField ?? null,
        fields: file.fields,
        rows,
        ...rulesOf(file),
      }),
      workbook: workbookOf(file.workbook),
      presentation: {
        scenario: file.scenario,
        columns: file.columns,
        kpis: variant.kpis.map(storedKeyFigure),
        workbook: file.workbook,
      },
    };
  }
}
