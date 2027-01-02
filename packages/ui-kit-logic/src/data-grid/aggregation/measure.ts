// A measure is a column the grid aggregates, and how its cells are read. Reading is where the aggregation rules for
// awkward input live, once, for every aggregator:
// - a blank cell (`null`, `undefined`, or text that is empty after trimming) is SKIPPED and COUNTED as a null;
// - a cell that is not a number is REPORTED as invalid (with its row and a preview) and never coerced to 0;
// - a number is read through its shortest round-trip text, so `0.1` is exactly 0.1; text and bigints are exact;
// - a money cell holds whole minor units: a fraction, or a float beyond the safe integers, is invalid.
// Each cell is classified once per measure, then any set of rows (a group, a pivot cell) is sampled by row index, so
// grouping by several levels never parses a cell twice.

import { itemAt } from "../../list/item-at";
import { GridDecimal, previewDecimalInput, type DecimalParseFailureReason } from "../decimal/decimal";
import type { CurrencyUnit } from "../money/currency";

/** A numeric cell as a row holds it: decimal text, a number, a bigint, or blank. */
export type NumericCellInput = string | number | bigint | null | undefined;

/** A category cell (for counts and distinct counts): compared by its text, so `1` and `"1"` are one category. */
export type CategoryCellInput = string | number | bigint | boolean | null | undefined;

/** What a measure holds: exact decimals, money in minor units of one currency, or categories. */
export type MeasureKind = "decimal" | "money" | "category";

/**
 * How to read a measure from a row. `weight` (decimal and money measures) is the weight of each row for a weighted
 * average. A money measure has one currency: rows in several currencies are grouped by currency first.
 */
export type GridMeasureSource<TRow> =
  | {
      readonly kind: "decimal";
      readonly read: (row: TRow) => NumericCellInput;
      readonly weight?: (row: TRow) => NumericCellInput;
    }
  | {
      readonly kind: "money";
      readonly unit: CurrencyUnit;
      /** The cell's amount in whole minor units (`1234` is 12.34 MYR). */
      readonly read: (row: TRow) => NumericCellInput;
      readonly weight?: (row: TRow) => NumericCellInput;
    }
  | { readonly kind: "category"; readonly read: (row: TRow) => CategoryCellInput };

/** A measure with its id, which names its results. */
export type GridMeasure<TRow> = GridMeasureSource<TRow> & { readonly id: string };

/** Why a cell is invalid: the decimal parser's reasons, plus `not-an-integer` and `unsafe-integer` for money. */
export type InvalidCellReason = DecimalParseFailureReason | "not-an-integer" | "unsafe-integer";

/** One classified numeric cell. */
export type NumericCell =
  | { readonly kind: "value"; readonly value: GridDecimal }
  | { readonly kind: "blank" }
  | { readonly kind: "invalid"; readonly reason: InvalidCellReason; readonly preview: string };

/** One classified category cell. */
export type CategoryCell = { readonly kind: "value"; readonly value: string } | { readonly kind: "blank" };

/** Every row of a measure, classified once. Money cells hold minor units as integer decimals. */
export type ClassifiedMeasure =
  | {
      readonly kind: "decimal";
      readonly cells: readonly NumericCell[];
      readonly weights: readonly NumericCell[] | null;
    }
  | {
      readonly kind: "money";
      readonly unit: CurrencyUnit;
      readonly cells: readonly NumericCell[];
      readonly weights: readonly NumericCell[] | null;
    }
  | { readonly kind: "category"; readonly cells: readonly CategoryCell[] };

/** An invalid cell, as a report shows it: its row (an index into the rows given), why, and its text cut short. */
export interface InvalidCellSample {
  readonly rowIndex: number;
  readonly reason: InvalidCellReason;
  readonly preview: string;
}

/** How a sample's cells were read: nothing is dropped without being counted here. */
export interface AggregationStats {
  /** Rows in the sample. */
  readonly rows: number;
  /** Cells that held a valid value. */
  readonly values: number;
  /** Blank cells: skipped, and counted. */
  readonly nulls: number;
  /** Invalid cells: skipped, counted, and the first few kept in `invalidSamples`. */
  readonly invalid: number;
  readonly invalidSamples: readonly InvalidCellSample[];
}

/** The most invalid cells a report keeps. The count goes on past it. */
export const MAX_INVALID_SAMPLES = 10;

/**
 * The valid values of a set of rows. For money, `values` are minor units (as integer decimals) of `unit`. `weighted`
 * holds each valid value whose weight is valid too, with that weight (a blank or invalid weight leaves its value out of
 * a weighted average only); it is `null` when the measure has no weight.
 */
export type MeasureSample =
  | {
      readonly kind: "decimal";
      readonly stats: AggregationStats;
      readonly values: readonly GridDecimal[];
      readonly weighted: readonly WeightedValue[] | null;
    }
  | {
      readonly kind: "money";
      readonly unit: CurrencyUnit;
      readonly stats: AggregationStats;
      readonly values: readonly GridDecimal[];
      readonly weighted: readonly WeightedValue[] | null;
    }
  | { readonly kind: "category"; readonly stats: AggregationStats; readonly values: readonly string[] };

const BLANK_NUMERIC: NumericCell = { kind: "blank" };
const BLANK_CATEGORY: CategoryCell = { kind: "blank" };

/** Whether a present cell is blank: its text is empty once trimmed. */
function isBlankText(input: string | number | bigint | boolean): boolean {
  return String(input).trim() === "";
}

/** Reads one decimal cell. */
export function classifyDecimalCell(input: NumericCellInput): NumericCell {
  if (input === null || input === undefined || isBlankText(input)) {
    return BLANK_NUMERIC;
  }
  const parsed = GridDecimal.parse(input);
  return parsed.ok ? { kind: "value", value: parsed.value } : { kind: "invalid", ...parsed.error };
}

/** Reads one money cell: whole minor units, exactly. A float past the safe integers is refused, not rounded. */
export function classifyMinorUnitCell(input: NumericCellInput): NumericCell {
  if (Number.isInteger(input) && !Number.isSafeInteger(input)) {
    return { kind: "invalid", reason: "unsafe-integer", preview: previewDecimalInput(String(input)) };
  }
  const cell = classifyDecimalCell(input);
  if (cell.kind === "value" && cell.value.scale() > 0) {
    return { kind: "invalid", reason: "not-an-integer", preview: previewDecimalInput(String(input)) };
  }
  return cell;
}

/** Reads one category cell. */
export function classifyCategoryCell(input: CategoryCellInput): CategoryCell {
  return input === null || input === undefined || isBlankText(input) ? BLANK_CATEGORY : { kind: "value", value: String(input) };
}

/** Classifies every row of `measure` once. */
export function classifyMeasure<TRow>(rows: readonly TRow[], measure: GridMeasureSource<TRow>): ClassifiedMeasure {
  switch (measure.kind) {
    case "decimal": {
      const { weight } = measure;
      return {
        kind: "decimal",
        cells: rows.map((row) => classifyDecimalCell(measure.read(row))),
        weights: weight === undefined ? null : rows.map((row) => classifyDecimalCell(weight(row))),
      };
    }
    case "money": {
      const { weight } = measure;
      return {
        kind: "money",
        unit: measure.unit,
        cells: rows.map((row) => classifyMinorUnitCell(measure.read(row))),
        weights: weight === undefined ? null : rows.map((row) => classifyDecimalCell(weight(row))),
      };
    }
    case "category":
      return { kind: "category", cells: rows.map((row) => classifyCategoryCell(measure.read(row))) };
  }
}

/** Counts that a sample builds up while it reads cells. */
class StatsCounter {
  public rows = 0;
  public values = 0;
  public nulls = 0;
  public invalid = 0;
  public readonly invalidSamples: InvalidCellSample[] = [];

  /** Counts one cell. */
  public count(cell: NumericCell | CategoryCell, rowIndex: number): void {
    this.rows += 1;
    if (cell.kind === "value") {
      this.values += 1;
    } else if (cell.kind === "blank") {
      this.nulls += 1;
    } else {
      this.invalid += 1;
      if (this.invalidSamples.length < MAX_INVALID_SAMPLES) {
        this.invalidSamples.push({ rowIndex, reason: cell.reason, preview: cell.preview });
      }
    }
  }

  /** The counts as an immutable value. */
  public snapshot(): AggregationStats {
    return {
      rows: this.rows,
      values: this.values,
      nulls: this.nulls,
      invalid: this.invalid,
      invalidSamples: [...this.invalidSamples],
    };
  }
}

/** A value and its weight, for a weighted average. */
export interface WeightedValue {
  readonly value: GridDecimal;
  readonly weight: GridDecimal;
}

/** The valid numeric values (and their weights) of the rows at `indexes`. */
function sampleNumbers(
  cells: readonly NumericCell[],
  weights: readonly NumericCell[] | null,
  indexes: readonly number[],
): { readonly stats: AggregationStats; readonly values: GridDecimal[]; readonly weighted: WeightedValue[] | null } {
  const counter = new StatsCounter();
  const values: GridDecimal[] = [];
  const weighted: WeightedValue[] | null = weights === null ? null : [];
  for (const index of indexes) {
    const cell = itemAt(cells, index, BLANK_NUMERIC);
    counter.count(cell, index);
    if (cell.kind === "value") {
      values.push(cell.value);
      const weight = weights === null ? BLANK_NUMERIC : itemAt(weights, index, BLANK_NUMERIC);
      if (weighted !== null && weight.kind === "value") {
        weighted.push({ value: cell.value, weight: weight.value });
      }
    }
  }
  return { stats: counter.snapshot(), values, weighted };
}

/** Every row index of a classified measure, in order. */
function allIndexes(classified: ClassifiedMeasure): number[] {
  return Array.from({ length: classified.cells.length }, (_, index) => index);
}

/**
 * The sample of the rows at `indexes` (all rows when omitted), in that order. An index past the rows counts as a
 * blank cell, so a sample always has one row per index.
 */
export function sampleMeasure(classified: ClassifiedMeasure, indexes: readonly number[] = allIndexes(classified)): MeasureSample {
  switch (classified.kind) {
    case "decimal":
      return { kind: "decimal", ...sampleNumbers(classified.cells, classified.weights, indexes) };
    case "money":
      return { kind: "money", unit: classified.unit, ...sampleNumbers(classified.cells, classified.weights, indexes) };
    case "category": {
      const counter = new StatsCounter();
      const values: string[] = [];
      for (const index of indexes) {
        const cell = itemAt(classified.cells, index, BLANK_CATEGORY);
        counter.count(cell, index);
        if (cell.kind === "value") {
          values.push(cell.value);
        }
      }
      return { kind: "category", stats: counter.snapshot(), values };
    }
  }
}
