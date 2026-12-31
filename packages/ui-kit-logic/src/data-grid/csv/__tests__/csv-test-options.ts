// Builders the CSV tests share: valid options from an input, or a failed test.

import {
  createCsvParseOptions,
  createCsvWriteOptions,
  type CsvParseOptions,
  type CsvParseOptionsInput,
  type CsvWriteOptions,
  type CsvWriteOptionsInput,
} from "../csv-options";

/** Parse options for a test; an invalid input fails the test. */
export function parseOptions(input: CsvParseOptionsInput = {}): CsvParseOptions {
  const result = createCsvParseOptions(input);
  if (!result.success) throw result.error;
  return result.options;
}

/** Write options for a test; an invalid input fails the test. */
export function writeOptions(input: CsvWriteOptionsInput = {}): CsvWriteOptions {
  const result = createCsvWriteOptions(input);
  if (!result.success) throw result.error;
  return result.options;
}
