// The key figures of a showcase dataset (#51): the numbers a demo shows above its rows, such as the sum of a money
// column or how many rows are high risks. Each one that sums up a column is worked out by the API from the rows as they
// are now, on every read, so the figures follow every edit; the rows are read as stored, never as a screen shows them.

import { type DatasetRow, isDatasetNumber } from "./showcase-dataset.js";

/** How a key figure sums up its column: a sum, a count of the rows with a value, an average, a minimum or a maximum. */
export type KeyFigureAggregation = "sum" | "count" | "average" | "min" | "max";

/** What a key figure sums up: a column, how, and a factor it is multiplied by (12 makes a monthly figure a year's). */
export interface KeyFigureSource {
  readonly field: string;
  readonly aggregation: KeyFigureAggregation;
  readonly factor: number;
}

/** The numbers of `field` in `rows`: a row without a number there has none. */
function numbersOf(rows: readonly DatasetRow[], field: string): number[] {
  return rows.flatMap((row: DatasetRow): number[] => {
    const value = row[field];
    return isDatasetNumber(value) ? [value] : [];
  });
}

/**
 * The key figure of `rows`: of the numbers in the column, their sum, average, minimum or maximum; or the count of the
 * rows with any value there. Multiplied by the factor. `null` when there is nothing to average or compare.
 */
export function keyFigureOf(rows: readonly DatasetRow[], source: KeyFigureSource): number | null {
  const { field, aggregation, factor } = source;
  if (aggregation === "count") {
    return rows.filter((row: DatasetRow): boolean => row[field] !== null && row[field] !== undefined).length * factor;
  }
  const numbers = numbersOf(rows, field);
  const sum = numbers.reduce((total: number, value: number): number => total + value, 0);
  if (aggregation === "sum") return sum * factor;
  if (numbers.length === 0) return null;
  switch (aggregation) {
    case "average":
      return (sum / numbers.length) * factor;
    case "min":
      return Math.min(...numbers) * factor;
    case "max":
      return Math.max(...numbers) * factor;
  }
}
