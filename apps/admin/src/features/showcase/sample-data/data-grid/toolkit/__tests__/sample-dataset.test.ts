import { BUILT_IN_AGGREGATOR_IDS, createFormulaEngine } from "@repo/ui-kit-logic";
import { DATA_TABLE_CELL_RENDERER_KEYS } from "@repo/ui/components/data-table-cells/registry/cell-registry";
import * as fc from "fast-check";
import { beforeAll, describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import {
  defineSampleDataset,
  SampleAggregationSchema,
  SampleColumnHintSchema,
  SampleRendererKeySchema,
  type SampleScenario,
} from "../sample-dataset";
import { eagerRows, lazyRows } from "../sample-rows";
import { SampleSheet, SampleSheetError, sampleWorkbook } from "../sample-workbook";

beforeAll(() => {
  fc.configureGlobal({ seed: 51_013, numRuns: 50 });
});

const SCENARIO: SampleScenario = {
  id: "toolkit-test",
  number: "T1",
  title: "Toolkit test",
  catalogue: "extra",
  entry: "DataTable",
  preset: "records",
};

const RowSchema = z.object({ id: z.string(), amount: z.int() });
type Row = z.output<typeof RowSchema>;

const eager = defineSampleDataset<Row>({
  scenario: SCENARIO,
  mode: "eager",
  rowSchema: RowSchema,
  rowId: (row): string => row.id,
  defaultSize: 5,
  maxSize: 20,
  columns: [
    { id: "amount", header: "Amount", renderer: "currency", format: { type: "currency", currency: "MYR" }, aggregation: "sum" },
  ],
  generate: (random, size): Row[] =>
    Array.from({ length: size }, (_, index): Row => ({ id: `r${String(index)}`, amount: random.integer(0, 1000) })),
  kpis: (rows) => [
    {
      id: "total",
      label: "Total",
      format: { type: "currency", currency: "MYR" },
      value: { current: rows.reduce((sum, row): number => sum + row.amount, 0) },
      source: { columnId: "amount", aggregation: "sum" },
    },
  ],
  workbook: (random) => {
    const sheet = new SampleSheet("s1", "Sheet1", ["a", "b", "total"], ["value"]);
    const a = random.integer(1, 9);
    sheet.number("a", "value", a).number("b", "value", 2);
    sheet.formula("total", "value", `=SUM(${sheet.range("a", "value", "b", "value")})`).check("total", "value", "Total", a + 2);
    return sampleWorkbook([sheet]);
  },
});

const lazy = defineSampleDataset<Row>({
  scenario: { ...SCENARIO, id: "toolkit-lazy" },
  mode: "lazy",
  rowSchema: RowSchema,
  rowId: (row): string => row.id,
  defaultSize: 100_000,
  maxSize: 100_000,
  columns: [],
  rowAt: (random, index): Row => ({ id: `r${String(index)}`, amount: random.integer(0, 1000) }),
});

describe("the hint vocabularies match the kit", () => {
  it("names exactly the renderer keys of @repo/ui's cell registry", () => {
    expect(SampleRendererKeySchema.options).toEqual([...DATA_TABLE_CELL_RENDERER_KEYS]);
  });

  it("names exactly the built-in aggregators of @repo/ui-kit-logic", () => {
    expect(SampleAggregationSchema.options).toEqual([...BUILT_IN_AGGREGATOR_IDS]);
  });

  it("refuses a variant the renderer does not have, and a format that does not parse", () => {
    expect(SampleColumnHintSchema.safeParse({ id: "x", header: "X", renderer: "bar", variant: "pie" }).success).toBe(false);
    expect(SampleColumnHintSchema.safeParse({ id: "x", header: "X", renderer: "text", variant: "line" }).success).toBe(false);
    expect(SampleColumnHintSchema.safeParse({ id: "x", header: "X", renderer: "bar", variant: "diverging" }).success).toBe(true);
    expect(SampleColumnHintSchema.safeParse({ id: "x", header: "X", renderer: "strip", variant: "swarm" }).success).toBe(true);
    expect(
      SampleColumnHintSchema.safeParse({ id: "x", header: "X", renderer: "currency", format: { type: "currency" } }).success,
    ).toBe(false);
    expect(() =>
      defineSampleDataset<Row>({
        scenario: SCENARIO,
        mode: "eager",
        rowSchema: RowSchema,
        rowId: (row): string => row.id,
        defaultSize: 1,
        maxSize: 1,
        columns: [{ id: "x", header: "X", renderer: "number", format: { type: "numberPattern", pattern: "" } }],
        generate: (): Row[] => [],
      }),
    ).toThrow(z.ZodError);
  });
});

describe("defineSampleDataset", () => {
  it("seeds from the scenario id and makes the default size", () => {
    expect(eager.rows().length).toBe(5);
    expect(eager.rows().toArray()).toEqual(eager.rows().toArray());
    expect(eager.lazy).toBe(false);
    expect(eager.columns.at(0)?.editable).toBe(false);
  });

  it("makes the same rows for the same seed and size, clamped to the bounds (property)", () => {
    fc.assert(
      fc.property(fc.integer(), fc.integer({ min: -5, max: 40 }), (seed, size) => {
        const rows = eager.rows({ seed, size }).toArray();
        expect(rows).toEqual(eager.rows({ seed, size }).toArray());
        expect(rows).toHaveLength(Math.min(Math.max(0, size), 20));
      }),
    );
    expect(eager.rows({ size: Number.NaN }).length).toBe(5);
  });

  it("computes and parses KPIs, and none for a dataset without them", () => {
    const rows = eager.rows().toArray();
    expect(eager.kpis(rows).at(0)?.value.current).toBe(rows.reduce((sum, row): number => sum + row.amount, 0));
    expect(lazy.kpis([])).toEqual([]);
  });

  it("makes lazy rows on demand, each the same however it is reached", () => {
    const rows = lazy.rows();
    expect(lazy.lazy).toBe(true);
    expect(rows.length).toBe(100_000);
    expect(rows.at(99_999)).toEqual(lazy.rows().slice(99_999).at(0));
    expect(rows.at(100_000)).toBeUndefined();
    expect(rows.at(-1)).toBeUndefined();
    expect(rows.at(1.5)).toBeUndefined();
    expect(rows.slice(10, 13).map((row): string => row.id)).toEqual(["r10", "r11", "r12"]);
    expect(lazy.rows({ size: 3 }).toArray()).toHaveLength(3);
    expect(lazy.workbook).toBeNull();
  });

  it("builds a workbook the formula engine works out to the stated checks", () => {
    const workbook = eager.workbook?.();
    expect(workbook?.checks).toHaveLength(1);
    const engine = createFormulaEngine({ sheets: workbook?.sheets, cells: workbook?.cells, names: workbook?.names });
    expect(engine.warnings).toEqual([]);
    for (const check of workbook?.checks ?? []) {
      expect(engine.valueOf(check)).toEqual({ kind: "number", value: check.expected });
    }
    expect(eager.workbook?.({ seed: 3 })).toEqual(eager.workbook?.({ seed: 3 }));
  });
});

describe("rows", () => {
  it("copies eager rows and clamps windows", () => {
    const source = [1, 2, 3];
    const rows = eagerRows(source);
    source.push(4);
    expect(rows.toArray()).toEqual([1, 2, 3]);
    expect(rows.slice(-5, 2)).toEqual([1, 2]);
    expect(rows.slice(2, 1)).toEqual([]);
    expect(rows.slice(1)).toEqual([2, 3]);
    expect(rows.at(-1)).toBeUndefined();
    expect(rows.at(2)).toBe(3);
  });

  it("makes lazy rows only when read", () => {
    const made: number[] = [];
    const rows = lazyRows(5, (index): number => {
      made.push(index);
      return index * 2;
    });
    expect(made).toEqual([]);
    expect(rows.slice(3, 99)).toEqual([6, 8]);
    expect(rows.toArray()).toEqual([0, 2, 4, 6, 8]);
  });
});

describe("SampleSheet", () => {
  it("writes A1 addresses and ranges from ids, with pins", () => {
    const sheet = new SampleSheet("s", "Plan", ["r1", "r2"], ["a", "b", "c"]);
    expect(sheet.address("r2", "c")).toBe("C2");
    expect(sheet.address("r1", "a", "both")).toBe("$A$1");
    expect(sheet.address("r1", "b", "row")).toBe("B$1");
    expect(sheet.address("r1", "b", "column")).toBe("$B1");
    expect(sheet.range("r1", "a", "r2", "b")).toBe("A1:B2");
  });

  it("keeps the last input of a cell, and refuses ids the sheet does not have", () => {
    const sheet = new SampleSheet("s", "Plan", ["r1"], ["a"]);
    sheet.number("r1", "a", 1).text("r1", "a", "two");
    expect(sheet.cells()).toEqual([
      { cell: { sheetId: "s", rowId: "r1", columnId: "a" }, input: { kind: "text", value: "two" } },
    ]);
    expect(() => sheet.address("r9", "a")).toThrow(SampleSheetError);
    expect(() => sheet.check("r1", "z", "x", 1)).toThrow(SampleSheetError);
    expect(sampleWorkbook([sheet]).names).toEqual([]);
  });

  it("takes money in sen and writes it, and its checks, in ringgit", () => {
    const sheet = new SampleSheet("s", "Plan", ["r1"], ["a"]);
    sheet.money("r1", "a", 12_345).moneyCheck("r1", "a", "Amount", 12_345);
    expect(sheet.cells()).toEqual([
      { cell: { sheetId: "s", rowId: "r1", columnId: "a" }, input: { kind: "number", value: 123.45 } },
    ]);
    expect(sheet.checks()).toEqual([{ sheetId: "s", rowId: "r1", columnId: "a", label: "Amount", expected: 123.45 }]);
  });
});
