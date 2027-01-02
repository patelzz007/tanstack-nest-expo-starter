// The parts the workbook scenario examples share (#51, plan 11.3): a dataset's workbook sheet as the Spreadsheet's
// records or as one of its extra sheets, the records a sheet's document holds after a change, the preset with some
// features configured, a validator that lets only the input cells take a value, and the line above a sheet that says
// what to try and which cells are inputs.

import { ShowcaseWorkbookSchema, type ShowcaseWorkbook } from "@repo/contracts/showcase";
import {
  ColumnFormatSchema,
  gridCellValue,
  workbookColumn as logicWorkbookColumn,
  type ColumnFormatInput,
  type FormulaCellInput,
  type FormulaSheetDefinition,
  type WorkbookColumn,
} from "@repo/ui-kit-logic";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@repo/ui/components/empty";
import {
  spreadsheetPreset,
  type GridDocument,
  type SpreadsheetCellValidator,
  type SpreadsheetColumn,
  type SpreadsheetFeature,
  type SpreadsheetSheetInput,
  type SpreadsheetValidationInput,
  type SpreadsheetValidationResult,
} from "@repo/ui/components/spreadsheet";
import { Sheet } from "lucide-react";
import * as React from "react";
import { z } from "zod";

import { useShowcaseDatasetMeta } from "@/features/showcase/application/showcase-dataset-source";
import {
  showcaseColumnHintsOf,
  showcaseKpisOf,
  type ShowcaseColumnHint,
  type ShowcaseKpi,
} from "@/features/showcase/utils/showcase-presentation";

/** What one cell of a record holds: text (a formula as its `=` text), a number, a logical, or nothing. */
export type SheetCellValue = string | number | boolean | null;

/** One row of a sheet: its id and its cells by column id (a `Map`, so no id can reach an object's prototype). */
export interface SheetRecord {
  readonly id: string;
  readonly cells: ReadonlyMap<string, SheetCellValue>;
}

const NumberSchema = z.number();

/** A cell's value as a number, or `null` when it holds none (text, a formula, a logical, nothing). */
export function numberOf(value: SheetCellValue | undefined): number | null {
  const parsed = NumberSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

const TextSchema = z.string();

/** A cell's value as text, or `null` when it holds none. */
export function textOf(value: SheetCellValue | undefined): string | null {
  const parsed = TextSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** A list's first item and the rest. Throws for an empty list: a bug in the example. */
export function splitFirst<TItem>(list: readonly TItem[]): { readonly first: TItem; readonly rest: readonly TItem[] } {
  const [first, ...rest] = list;
  if (first === undefined) {
    throw new Error("The list is empty.");
  }
  return { first, rest };
}

/** What a sheet row of a workbook on the API holds: its id, and each column's cell as typed. */
const SheetRowCellsSchema = z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()]));

/** A sheet row the API serves as a record: its id, and its other cells by column id. */
export function sheetRecordOf(row: z.core.util.JSONType): SheetRecord {
  const { id, ...cells } = SheetRowCellsSchema.parse(row);
  return { id: String(id), cells: new Map(Object.entries(cells)) };
}

/** What reads a workbook sheet's row the API serves (`useShowcaseWorkbookSheet`) into the sheet's record. */
export interface SheetRowReader<TRecord> {
  parse(row: z.core.util.JSONType): TRecord;
}

/** Reads the rows of a workbook's sheet as records. */
export const SHEET_RECORDS: SheetRowReader<SheetRecord> = { parse: sheetRecordOf };

/** A record's id, for `getRowId`. */
export function recordId(record: SheetRecord): string {
  return record.id;
}

/** A cell's input as the value a record holds: a formula as its `=` text, an empty cell as `null`. */
export function recordValueOf(input: FormulaCellInput): SheetCellValue {
  switch (input.kind) {
    case "empty":
      return null;
    case "formula":
      return input.text;
    default:
      return input.value;
  }
}

/** The workbook's sheet of this id. Throws for one the workbook does not have: a bug in the example. */
export function workbookSheet(workbook: ShowcaseWorkbook, sheetId: string): FormulaSheetDefinition {
  const sheet = workbook.sheets.find((candidate): boolean => candidate.id === sheetId);
  if (sheet === undefined) {
    throw new Error(`The workbook has no sheet "${sheetId}".`);
  }
  return sheet;
}

/** The language the workbook scenarios write their numbers and dates in. */
export const SHEET_LOCALE = "en-MY";

/** A dataset's workbook, read from its description, or `null` when the description holds none. */
export function parseWorkbook(workbook: z.core.util.JSONType): ShowcaseWorkbook | null {
  const parsed = ShowcaseWorkbookSchema.safeParse(workbook);
  return parsed.success ? parsed.data : null;
}

/** What a workbook scenario reads from its dataset's description: the workbook, the key figures and the column hints. */
export interface ScenarioWorkbook {
  /** `null` when the description came back without a workbook. */
  readonly workbook: ShowcaseWorkbook | null;
  readonly kpis: readonly ShowcaseKpi[];
  readonly hints: readonly ShowcaseColumnHint[];
  /** How many rows the dataset holds. */
  readonly total: number;
}

/**
 * A workbook scenario's dataset description, read once from `/showcase-datasets/:id`: the render waits for it, on the
 * server too, so the HTML carries the sheet and its key figures.
 */
export function useScenarioWorkbook(datasetId: string): ScenarioWorkbook {
  const meta = useShowcaseDatasetMeta(datasetId);
  return React.useMemo(
    (): ScenarioWorkbook => ({
      workbook: parseWorkbook(meta.workbook),
      kpis: showcaseKpisOf(meta.kpis),
      hints: showcaseColumnHintsOf(meta.columns),
      total: meta.total,
    }),
    [meta],
  );
}

/** A scenario's description with its workbook. */
export interface LoadedScenarioWorkbook extends ScenarioWorkbook {
  readonly workbook: ShowcaseWorkbook;
}

/** What the gate of a workbook scenario takes. */
export interface ScenarioWorkbookGateProps {
  readonly datasetId: string;
  /** What the dataset is called in a sentence: "stock mix". */
  readonly label: string;
  /** The scenario's sheet, drawn once the description holds its workbook. */
  readonly children: (scenario: LoadedScenarioWorkbook) => React.JSX.Element;
}

/**
 * Reads a workbook scenario's description and draws its sheet, or, when the description came back without a
 * workbook, says so: there is nothing to edit, and reloading asks again.
 */
export function ScenarioWorkbookGate({ datasetId, label, children }: ScenarioWorkbookGateProps): React.JSX.Element {
  const scenario = useScenarioWorkbook(datasetId);
  const { workbook } = scenario;
  return workbook === null ? <ScenarioNoWorkbook label={label} /> : children({ ...scenario, workbook });
}

/** The empty state of a scenario whose dataset holds no workbook. */
export function ScenarioNoWorkbook({ label }: { readonly label: string }): React.JSX.Element {
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Sheet aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>No workbook to show</EmptyTitle>
        <EmptyDescription>{`The ${label} dataset came back without its workbook, so there is nothing to edit yet. Reload the page to ask for it again.`}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

/** The rows of one workbook sheet, in its order, with every cell's input. */
export function sheetRecords(workbook: ShowcaseWorkbook, sheetId: string): SheetRecord[] {
  const sheet = workbookSheet(workbook, sheetId);
  const cells = new Map(sheet.rowIds.map((rowId): [string, Map<string, SheetCellValue>] => [rowId, new Map()]));
  for (const edit of workbook.cells) {
    if (edit.cell.sheetId === sheetId) {
      cells.get(edit.cell.rowId)?.set(edit.cell.columnId, recordValueOf(edit.input));
    }
  }
  return [...cells].map(([id, row]): SheetRecord => ({ id, cells: row }));
}

/** The records a sheet's document holds after a change, in its order, with every column (a cleared cell as `null`). */
export function documentRecords(document: GridDocument): SheetRecord[] {
  const { model } = document;
  return model.rowIds.map((rowId): SheetRecord => ({
    id: rowId,
    cells: new Map(
      model.columnIds.map((columnId): [string, SheetCellValue] => [columnId, gridCellValue(model, rowId, columnId)]),
    ),
  }));
}

/**
 * The records after a change laid over the records before it: a cell the later records hold wins, and a cell only the
 * earlier ones hold (a column the sheet did not show) is kept. Rows keep the earlier order.
 */
export function mergeRecords(before: readonly SheetRecord[], after: readonly SheetRecord[]): SheetRecord[] {
  const later = new Map(after.map((record): [string, SheetRecord] => [record.id, record]));
  return before.map((record): SheetRecord => {
    const update = later.get(record.id);
    return update === undefined ? record : { id: record.id, cells: new Map([...record.cells, ...update.cells]) };
  });
}

/** The options of a records' column beyond its id, header and accessor. */
export type RecordColumnOptions = Omit<SpreadsheetColumn<SheetRecord>, "id" | "header" | "accessor">;

/** A column of the records' sheet that reads the record's cell of the same id. */
export function recordColumn(id: string, header: string, options: RecordColumnOptions = {}): SpreadsheetColumn<SheetRecord> {
  return { id, header, accessor: (record): SheetCellValue => record.cells.get(id) ?? null, ...options };
}

/** The options of an extra sheet's column, with its format as the formatting module takes it. */
export interface SheetColumnOptions {
  readonly label: string;
  readonly readOnly?: boolean | undefined;
  readonly formulas?: boolean | undefined;
  readonly format?: ColumnFormatInput | undefined;
}

/** A column of an extra sheet. */
export function sheetColumn(id: string, options: SheetColumnOptions): WorkbookColumn {
  return logicWorkbookColumn(id, {
    label: options.label,
    readOnly: options.readOnly ?? false,
    formulas: options.formulas ?? false,
    format: options.format === undefined ? null : ColumnFormatSchema.parse(options.format),
  });
}

/** An extra sheet of these records and columns, after the records' sheet. */
export function extraSheet(
  id: string,
  name: string,
  records: readonly SheetRecord[],
  columns: readonly WorkbookColumn[],
): SpreadsheetSheetInput {
  return {
    id,
    name,
    columns,
    rows: records.map((record) => ({
      rowId: record.id,
      values: [...record.cells].map(([columnId, value]) => ({ columnId, value })),
    })),
  };
}

/** `spreadsheetPreset()`, with these features in place of the preset's own of the same id, and any others added. */
export function presetWith(...features: readonly SpreadsheetFeature[]): SpreadsheetFeature[] {
  const replaced = new Set(features.map((feature): string => feature.id));
  return [...spreadsheetPreset().filter((feature): boolean => !replaced.has(feature.id)), ...features];
}

/** Which cells take a value, and what else a value there must be. */
export interface InputCellRule {
  /** Whether a person may type into the cell. */
  readonly isInput: (cell: SpreadsheetValidationInput) => boolean;
  /** What a refused cell says, such as "Only the blue inputs take a value." */
  readonly refusal: string;
  /** What the value of an input cell must be. Any value by default. */
  readonly check?: ((cell: SpreadsheetValidationInput) => SpreadsheetValidationResult) | undefined;
}

const OK: SpreadsheetValidationResult = { ok: true };

/** A validator that lets only the input cells take a value, and checks the value there. */
export function inputCellValidator(rule: InputCellRule): SpreadsheetCellValidator {
  return {
    validate: (cell): SpreadsheetValidationResult => {
      if (!rule.isInput(cell)) {
        return { ok: false, message: rule.refusal };
      }
      return rule.check?.(cell) ?? OK;
    },
  };
}

/** The props of {@link ScenarioSheetIntro}. */
export interface ScenarioSheetIntroProps {
  /** What to try, in a sentence or two. */
  readonly tryThis: string;
  /** Which cells take a value. */
  readonly inputs: string;
  /** Controls beside the words, such as a horizon picker. */
  readonly children?: React.ReactNode;
}

/** The short lines above a sheet: what to try, and which cells are inputs. */
export function ScenarioSheetIntro({ tryThis, inputs, children }: ScenarioSheetIntroProps): React.JSX.Element {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex max-w-3xl flex-col gap-1 text-sm text-muted-foreground">
        <p>
          <span className="font-medium text-foreground">Try it: </span>
          {tryThis}
        </p>
        <p>
          <span className="font-medium text-foreground">Inputs: </span>
          {inputs}
        </p>
      </div>
      {children}
    </div>
  );
}
