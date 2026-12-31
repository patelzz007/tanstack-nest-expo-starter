// The checks every scenario's dataset passes, whatever its rows: schema validity, unique ids, determinism, sizes, money
// as whole minor units, KPI tiles that equal the column they roll up (exactly, for money), no common real name, and,
// for a spreadsheet scenario, a workbook the formula engine works out without an error and to its stated checks.

import { createFormulaEngine, type FormulaCellId } from "@repo/ui-kit-logic";
import { expect } from "vite-plus/test";
import { z } from "zod";

import { COMMON_REAL_NAMES } from "../toolkit/__tests__/common-real-names";
import type { SampleColumnHint, SampleDataset, SampleKpi } from "../toolkit/sample-dataset";
import { seedOf } from "../toolkit/sample-random";

/** How many rows of a lazy dataset are checked at each end. */
const LAZY_WINDOW = 250;

/** The rows a check reads: all of an eager dataset, both ends and the middle of a lazy one. */
export function checkedRows<TRow>(dataset: SampleDataset<TRow>): TRow[] {
  const rows = dataset.rows();
  if (!dataset.lazy) {
    return rows.toArray();
  }
  const middle = Math.floor(rows.length / 2);
  return [...rows.slice(0, LAZY_WINDOW), ...rows.slice(middle, middle + LAZY_WINDOW), ...rows.slice(rows.length - LAZY_WINDOW)];
}

/** A column's values, read through a schema so a value of the wrong type fails the check. */
function valuesOf<TValue>(rows: readonly object[], columnId: string, schema: z.ZodType<TValue>): TValue[] {
  const RowSchema = z.object({ [columnId]: schema });
  return rows.map((row): TValue => {
    const parsed = RowSchema.safeParse(row);
    if (!parsed.success) {
      throw new Error(`Column ${columnId}: ${parsed.error.message}`);
    }
    return schema.parse(Object.values(parsed.data).at(0));
  });
}

/** Whether a hint holds money: a currency format, so its values are whole minor units. */
function isMoney(hint: SampleColumnHint): boolean {
  return hint.format?.type === "currency";
}

/** Checks one money column: every value (or every value of its map) a safe integer, or null. */
function checkMoneyColumn(rows: readonly object[], hint: SampleColumnHint): void {
  const unit = z.int().nullable();
  if (hint.repeat === undefined) {
    valuesOf(rows, hint.id, unit);
    return;
  }
  valuesOf(rows, hint.id, z.record(z.string(), unit));
}

/** Checks a KPI tile against the column it rolls up. Money is compared exactly, as `bigint`. */
function checkKpi(rows: readonly object[], kpi: SampleKpi, hints: readonly SampleColumnHint[]): void {
  const source = kpi.source;
  if (source === undefined) {
    return;
  }
  const hint = hints.find((candidate): boolean => candidate.id === source.columnId);
  expect(hint, `KPI ${kpi.id} rolls up ${source.columnId}, which has no hint`).toBeDefined();
  const values = valuesOf(rows, source.columnId, z.number().nullable()).filter((value): value is number => value !== null);
  switch (source.aggregation) {
    case "sum":
      if (kpi.format.type === "currency") {
        const exact = values.reduce((sum, value): bigint => sum + BigInt(value), 0n);
        expect(BigInt(kpi.value.current), `KPI ${kpi.id}`).toBe(exact);
      } else {
        expect(kpi.value.current, `KPI ${kpi.id}`).toBeCloseTo(
          values.reduce((sum, value): number => sum + value, 0),
          6,
        );
      }
      return;
    case "count":
      expect(kpi.value.current, `KPI ${kpi.id}`).toBe(values.length);
      return;
    case "average":
      expect(kpi.value.current, `KPI ${kpi.id}`).toBeCloseTo(
        values.reduce((sum, value): number => sum + value, 0) / values.length,
        6,
      );
      return;
    case "min":
      expect(kpi.value.current, `KPI ${kpi.id}`).toBe(Math.min(...values));
      return;
    case "max":
      expect(kpi.value.current, `KPI ${kpi.id}`).toBe(Math.max(...values));
  }
}

/** Checks that no word of the rows is a common real name. */
function checkNoRealNames(rows: readonly object[]): void {
  const words = new Set(
    JSON.stringify(rows)
      .toLowerCase()
      .match(/[a-z]+/gu) ?? [],
  );
  const found = [...words].filter((word): boolean => COMMON_REAL_NAMES.has(word));
  expect(found, "common real names in the rows").toEqual([]);
}

/** Checks a workbook: no warning, no formula that works out to an error, and every stated check. */
function checkWorkbook<TRow>(dataset: SampleDataset<TRow>): void {
  const workbookOf = dataset.workbook;
  if (workbookOf === null) {
    return;
  }
  const workbook = workbookOf();
  expect(workbook).toEqual(workbookOf());
  const engine = createFormulaEngine({ sheets: workbook.sheets, cells: workbook.cells, names: workbook.names });
  expect(engine.warnings).toEqual([]);
  expect(workbook.checks.length, "a workbook states at least one check").toBeGreaterThan(0);
  for (const edit of workbook.cells) {
    if (edit.input.kind === "formula") {
      const value = engine.valueOf(edit.cell);
      expect(value.kind, `${edit.cell.sheetId}!${engine.addressOf(edit.cell) ?? "?"} ${edit.input.text}`).not.toBe("error");
    }
  }
  for (const check of workbook.checks) {
    const cell: FormulaCellId = { sheetId: check.sheetId, rowId: check.rowId, columnId: check.columnId };
    const value = engine.valueOf(cell);
    expect(value.kind, check.label).toBe("number");
    expect(value.kind === "number" ? value.value : Number.NaN, check.label).toBeCloseTo(check.expected, 6);
  }
}

/** Every check of a dataset. */
export function checkDataset<TRow extends object>(dataset: SampleDataset<TRow>): void {
  expect(dataset.defaultSize).toBeLessThanOrEqual(dataset.maxSize);
  expect(dataset.seed).toBe(seedOf(dataset.scenario.id));
  const rows = dataset.rows();
  expect(rows.length).toBe(dataset.defaultSize);
  const checked = checkedRows(dataset);
  for (const row of checked) {
    const parsed = dataset.rowSchema.safeParse(row);
    expect(parsed.error, `row ${dataset.rowId(row)}`).toBeUndefined();
  }
  const ids = checked.map((row): string => dataset.rowId(row));
  expect(new Set(ids).size, "row ids are unique").toBe(ids.length);
  // Same seed, same rows; another seed, other rows.
  expect(dataset.rows().slice(0, 50)).toEqual(rows.slice(0, 50));
  expect(dataset.rows({ seed: dataset.seed + 1 }).slice(0, 50)).not.toEqual(rows.slice(0, 50));
  // Every hint names a field the rows have.
  for (const hint of dataset.columns) {
    expect(
      checked.some((row): boolean => Object.hasOwn(row, hint.id)),
      `column ${hint.id} is a field of the rows`,
    ).toBe(true);
    if (isMoney(hint)) {
      checkMoneyColumn(checked, hint);
    }
  }
  expect(new Set(dataset.columns.map((hint): string => hint.id)).size, "column ids are unique").toBe(dataset.columns.length);
  const all = dataset.lazy ? checked : rows.toArray();
  for (const kpi of dataset.kpis(all)) {
    checkKpi(all, kpi, dataset.columns);
  }
  // The KPI band of a view filtered to nothing still parses: no division by zero, no NaN.
  expect(() => dataset.kpis([])).not.toThrow();
  checkNoRealNames(checked);
  checkWorkbook(dataset);
}

/** A short fingerprint of a dataset's first rows and its workbook, to pin them in a test (stable screenshots). */
export function fingerprintOf<TRow>(dataset: SampleDataset<TRow>): string {
  const rows = dataset.rows().slice(0, 100);
  const workbook = dataset.workbook === null ? null : dataset.workbook();
  return seedOf(JSON.stringify({ rows, workbook })).toString(16).padStart(8, "0");
}
