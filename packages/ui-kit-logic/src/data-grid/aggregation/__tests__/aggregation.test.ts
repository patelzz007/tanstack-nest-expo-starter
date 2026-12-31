import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import { LIST_SLOT_INDEX } from "../../../list/list-slot-index";
import { GridDecimal } from "../../decimal/decimal";
import type { CurrencyUnit } from "../../money/currency";
import { Money } from "../../money/money";
import {
  aggregateRows,
  aggregateSample,
  AggregationRequestSchema,
  computeAggregate,
  DEFAULT_AGGREGATION_SCALE,
  resolveAggregationRequest,
  runningTotals,
  type AggregationRequest,
} from "../aggregate";
import {
  aggregateValueAsDecimal,
  compareAggregatesForSort,
  compareAggregateValues,
  type AggregateEntry,
  type AggregateValue,
} from "../aggregate-value";
import { BUILT_IN_AGGREGATOR_IDS, sumOfSample, type GridAggregator } from "../aggregators";
import {
  classifyCategoryCell,
  classifyDecimalCell,
  classifyMeasure,
  classifyMinorUnitCell,
  MAX_INVALID_SAMPLES,
  sampleMeasure,
  type GridMeasure,
  type NumericCellInput,
} from "../measure";
import { createAggregatorRegistry, DuplicateAggregatorIdError } from "../registry";

const MYR: CurrencyUnit = { code: "MYR", exponent: 2 };

/** One sale of the reference dataset. Expected results below are worked out by hand. */
interface Sale {
  readonly region: string;
  readonly amount: NumericCellInput;
  readonly minor: NumericCellInput;
  readonly quantity: NumericCellInput;
}

/**
 * The reference dataset: valid amounts 10.10, 20.20, 0.1, 0.2 (sum 30.6), one blank and one invalid cell; quantities
 * (weights) 1, 3, 1, 1 for those amounts.
 */
const SALES: readonly Sale[] = [
  { region: "North", amount: "10.10", minor: 1010, quantity: 1 },
  { region: "North", amount: "20.20", minor: 2020n, quantity: "3" },
  { region: "North", amount: null, minor: null, quantity: 2 },
  { region: "South", amount: 0.1, minor: "10", quantity: 1 },
  { region: "South", amount: "0.2", minor: 20, quantity: 1 },
  { region: "South", amount: "abc", minor: "12.5", quantity: 1 },
];

const AMOUNT: GridMeasure<Sale> = { id: "amount", kind: "decimal", read: (sale) => sale.amount, weight: (sale) => sale.quantity };
const MINOR: GridMeasure<Sale> = {
  id: "minor",
  kind: "money",
  unit: MYR,
  read: (sale) => sale.minor,
  weight: (sale) => sale.quantity,
};
const REGION: GridMeasure<Sale> = { id: "region", kind: "category", read: (sale) => sale.region };

/** The value of the only entry of one request. */
function single<TRow>(rows: readonly TRow[], measure: GridMeasure<TRow>, request: AggregationRequest): AggregateValue {
  const entry = aggregateRows(rows, measure, [request]).at(LIST_SLOT_INDEX.first);
  if (entry === undefined) {
    throw new Error("no entry");
  }
  return entry.value;
}

/** An aggregate as comparable text: `decimal:0.3`, `money:MYR:30.30`, `count:2`, or its kind. */
function show(value: AggregateValue): string {
  switch (value.kind) {
    case "decimal":
      return `decimal:${value.value.toString()}`;
    case "money":
      return `money:${value.value.unit.code}:${value.value.toDecimalString()}`;
    case "count":
      return `count:${String(value.value)}`;
    case "error":
      return `error:${value.code}`;
    case "empty":
    case "division-by-zero":
      return value.kind;
  }
}

/** The decimal `text`, failing the test when it does not parse. */
function decimal(text: string): GridDecimal {
  const parsed = GridDecimal.parse(text);
  if (!parsed.ok) {
    throw new Error(text);
  }
  return parsed.value;
}

describe("reading cells", () => {
  it("skips and counts blanks, and reports invalid cells without coercing them", () => {
    const sample = sampleMeasure(classifyMeasure(SALES, AMOUNT));
    expect(sample.stats).toEqual({
      rows: 6,
      values: 4,
      nulls: 1,
      invalid: 1,
      invalidSamples: [{ rowIndex: 5, reason: "not-a-number", preview: "abc" }],
    });
  });

  it("treats undefined and whitespace as blank", () => {
    expect(classifyDecimalCell(undefined)).toEqual({ kind: "blank" });
    expect(classifyDecimalCell("   ")).toEqual({ kind: "blank" });
    expect(classifyCategoryCell("")).toEqual({ kind: "blank" });
    expect(classifyCategoryCell(false)).toEqual({ kind: "value", value: "false" });
  });

  it("reads money as whole minor units only", () => {
    expect(classifyMinorUnitCell(1234)).toEqual({ kind: "value", value: decimal("1234") });
    expect(classifyMinorUnitCell(12.5)).toEqual({ kind: "invalid", reason: "not-an-integer", preview: "12.5" });
    expect(classifyMinorUnitCell(2 ** 60)).toEqual({ kind: "invalid", reason: "unsafe-integer", preview: "1152921504606847000" });
    expect(classifyMinorUnitCell(2n ** 60n)).toEqual({ kind: "value", value: decimal("1152921504606846976") });
    expect(classifyMinorUnitCell("x")).toEqual({ kind: "invalid", reason: "not-a-number", preview: "x" });
    expect(classifyMinorUnitCell(null)).toEqual({ kind: "blank" });
  });

  it("keeps only the first invalid cells, but counts them all", () => {
    const rows = Array.from({ length: MAX_INVALID_SAMPLES + 5 }, () => "bad");
    const sample = sampleMeasure(classifyMeasure(rows, { kind: "decimal", read: (row: string) => row }));
    expect(sample.stats.invalid).toBe(MAX_INVALID_SAMPLES + 5);
    expect(sample.stats.invalidSamples).toHaveLength(MAX_INVALID_SAMPLES);
  });

  it("samples rows by index, and reads an index past the rows as blank", () => {
    const classified = classifyMeasure(SALES, AMOUNT);
    const sample = sampleMeasure(classified, [3, 4, 99]);
    expect(sample.stats).toMatchObject({ rows: 3, values: 2, nulls: 1 });
    const categories = sampleMeasure(classifyMeasure(SALES, REGION), [0, 99]);
    expect(categories.stats).toMatchObject({ rows: 2, values: 1, nulls: 1 });
  });

  it("pairs each value with its weight, leaving out blank weights", () => {
    const rows = [
      { amount: "1", weight: "2" },
      { amount: "3", weight: null },
    ];
    const sample = sampleMeasure(
      classifyMeasure(rows, { kind: "decimal", read: (row) => row.amount, weight: (row) => row.weight }),
    );
    expect(
      sample.kind !== "category" && sample.weighted?.map(({ value, weight }) => `${value.toString()}×${weight.toString()}`),
    ).toEqual(["1×2"]);
    const unweighted = sampleMeasure(classifyMeasure(rows, { kind: "money", unit: MYR, read: (row) => row.amount }));
    expect(unweighted.kind !== "category" && unweighted.weighted).toBeNull();
  });
});

describe("built-in aggregators on the reference dataset (decimal)", () => {
  it("sums 0.1 + 0.2 to exactly 0.3, and the whole set to 30.6", () => {
    expect(show(single(SALES.slice(3, 5), AMOUNT, { aggregator: "sum" }))).toBe("decimal:0.3");
    expect(show(single(SALES, AMOUNT, { aggregator: "sum" }))).toBe("decimal:30.6");
  });

  it("averages over the valid values only: 30.6 / 4 = 7.65", () => {
    expect(show(single(SALES, AMOUNT, { aggregator: "average" }))).toBe("decimal:7.65");
  });

  it("finds the minimum and maximum", () => {
    expect(show(single(SALES, AMOUNT, { aggregator: "min" }))).toBe("decimal:0.1");
    expect(show(single(SALES, AMOUNT, { aggregator: "max" }))).toBe("decimal:20.2");
  });

  it("counts values and distinct values (1.0 and 1 are one value)", () => {
    expect(show(single(SALES, AMOUNT, { aggregator: "count" }))).toBe("count:4");
    const rows = ["1", "1.0", "2", null];
    const measure: GridMeasure<string | null> = { id: "n", kind: "decimal", read: (row) => row };
    expect(show(single(rows, measure, { aggregator: "distinctCount" }))).toBe("count:2");
  });

  it("takes the median: the middle value, or the mean of the middle two", () => {
    expect(show(single(SALES, AMOUNT, { aggregator: "median" }))).toBe("decimal:5.15");
    const odd: GridMeasure<string> = { id: "n", kind: "decimal", read: (row) => row };
    expect(show(single(["3", "1", "2"], odd, { aggregator: "median" }))).toBe("decimal:2");
  });

  it("weights the average: (10.10×1 + 20.20×3 + 0.1×1 + 0.2×1) / 6 = 71 / 6", () => {
    expect(show(single(SALES, AMOUNT, { aggregator: "weightedAverage", scale: 4 }))).toBe("decimal:11.8333");
  });

  it("gives the share of the total as a fraction, against the context's base", () => {
    const north = sampleMeasure(classifyMeasure(SALES.slice(0, 3), AMOUNT));
    const grandTotal = decimal("30.6");
    const parentTotal = decimal("60.6");
    expect(show(computeAggregate(north, { aggregator: "percentOfTotal", scale: 4 }, { context: { grandTotal } }))).toBe(
      "decimal:0.9902",
    );
    expect(
      show(
        computeAggregate(
          north,
          { aggregator: "percentOfTotal", scale: 2, percentOf: "parent" },
          { context: { grandTotal, parentTotal } },
        ),
      ),
    ).toBe("decimal:0.5");
    expect(show(computeAggregate(north, { aggregator: "percentOfTotal" }))).toBe("decimal:1");
  });

  it("adds the preceding total to a running total", () => {
    const south = sampleMeasure(classifyMeasure(SALES.slice(3), AMOUNT));
    expect(show(computeAggregate(south, { aggregator: "runningTotal" }, { context: { precedingTotal: decimal("30.3") } }))).toBe(
      "decimal:30.6",
    );
    expect(show(computeAggregate(south, { aggregator: "runningTotal" }))).toBe("decimal:0.3");
  });

  it("rounds divisions to the scale with the rounding mode, half-even by default", () => {
    const rows = ["1", "2"];
    const measure: GridMeasure<string> = { id: "n", kind: "decimal", read: (row) => row };
    expect(show(single(rows, measure, { aggregator: "average", scale: 0 }))).toBe("decimal:2");
    expect(show(single(["1", "4"], measure, { aggregator: "average", scale: 0 }))).toBe("decimal:2");
    expect(show(single(["1", "4"], measure, { aggregator: "average", scale: 0, rounding: "half-up" }))).toBe("decimal:3");
    expect(show(single(["1", "1", "2"], measure, { aggregator: "average" }))).toBe("decimal:1.3333333333");
  });

  it("stays exact for values far past the safe integers", () => {
    const rows = [Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER, 10n ** 30n];
    const measure: GridMeasure<number | bigint> = { id: "n", kind: "decimal", read: (row) => row };
    expect(show(single(rows, measure, { aggregator: "sum" }))).toBe("decimal:1000000000000018014398509481982");
  });
});

describe("built-in aggregators on money (minor units)", () => {
  it("sums exactly in minor units", () => {
    expect(show(single(SALES, MINOR, { aggregator: "sum" }))).toBe("money:MYR:30.60");
    expect(show(single(SALES, MINOR, { aggregator: "min" }))).toBe("money:MYR:0.10");
    expect(show(single(SALES, MINOR, { aggregator: "max" }))).toBe("money:MYR:20.20");
  });

  it("rounds an average, median or weighted average once, to a whole minor unit", () => {
    expect(show(single(SALES, MINOR, { aggregator: "average" }))).toBe("money:MYR:7.65");
    expect(show(single(SALES, MINOR, { aggregator: "median" }))).toBe("money:MYR:5.15");
    const cents: GridMeasure<number> = { id: "c", kind: "money", unit: MYR, read: (row) => row };
    expect(show(single([1, 2], cents, { aggregator: "average" }))).toBe("money:MYR:0.02");
    expect(show(single([1, 4], cents, { aggregator: "average" }))).toBe("money:MYR:0.02");
    expect(show(single([1, 4], cents, { aggregator: "average", rounding: "half-up" }))).toBe("money:MYR:0.03");
    expect(show(single(SALES, MINOR, { aggregator: "weightedAverage" }))).toBe("money:MYR:11.83");
  });

  it("gives a percentage of total of money as a plain fraction", () => {
    expect(show(single(SALES, MINOR, { aggregator: "percentOfTotal" }))).toBe("decimal:1");
  });

  it("reports the invalid minor-unit cell", () => {
    const entry = aggregateRows(SALES, MINOR, [{ aggregator: "count" }]).at(LIST_SLOT_INDEX.first);
    expect(entry?.stats.invalidSamples).toEqual([{ rowIndex: 5, reason: "not-an-integer", preview: "12.5" }]);
  });
});

describe("empty groups, division by zero and errors", () => {
  const nothing: readonly Sale[] = [];

  it("gives `empty`, not zero, for every aggregate of nothing, and a count of zero", () => {
    for (const aggregator of ["sum", "average", "min", "max", "median", "percentOfTotal", "runningTotal", "weightedAverage"]) {
      expect(show(single(nothing, AMOUNT, { aggregator }))).toBe("empty");
    }
    expect(show(single(nothing, AMOUNT, { aggregator: "count" }))).toBe("count:0");
    expect(show(single(nothing, AMOUNT, { aggregator: "distinctCount" }))).toBe("count:0");
  });

  it("treats a group of blanks and invalid cells as empty", () => {
    expect(show(single(SALES.slice(2, 3), AMOUNT, { aggregator: "sum" }))).toBe("empty");
    expect(show(single(SALES.slice(5), AMOUNT, { aggregator: "average" }))).toBe("empty");
  });

  it("names a division by zero instead of returning a number", () => {
    const zeroWeights = [{ amount: "5", weight: "0" }];
    const measure: GridMeasure<{ amount: string; weight: string }> = {
      id: "n",
      kind: "decimal",
      read: (row) => row.amount,
      weight: (row) => row.weight,
    };
    expect(show(single(zeroWeights, measure, { aggregator: "weightedAverage" }))).toBe("division-by-zero");
    const sample = sampleMeasure(classifyMeasure(zeroWeights, measure));
    expect(
      show(computeAggregate(sample, { aggregator: "percentOfTotal" }, { context: { grandTotal: GridDecimal.zero() } })),
    ).toBe("division-by-zero");
  });

  it("gives `empty` for a weighted average whose weights are all blank", () => {
    const rows = [{ amount: "5", weight: null }];
    const measure: GridMeasure<{ amount: string; weight: null }> = {
      id: "n",
      kind: "decimal",
      read: (row) => row.amount,
      weight: (row) => row.weight,
    };
    expect(show(single(rows, measure, { aggregator: "weightedAverage" }))).toBe("empty");
  });

  it("refuses a weighted average of a measure with no weight", () => {
    const measure: GridMeasure<Sale> = { id: "a", kind: "decimal", read: (sale) => sale.amount };
    expect(show(single(SALES, measure, { aggregator: "weightedAverage" }))).toBe("error:unsupported-measure");
  });

  it("only counts a category measure", () => {
    expect(show(single(SALES, REGION, { aggregator: "count" }))).toBe("count:6");
    expect(show(single(SALES, REGION, { aggregator: "distinctCount" }))).toBe("count:2");
    expect(show(single(SALES, REGION, { aggregator: "sum" }))).toBe("error:unsupported-measure");
  });

  it("names an unknown aggregator", () => {
    expect(show(single(SALES, AMOUNT, { aggregator: "mode" }))).toBe("error:unknown-aggregator");
  });
});

describe("custom aggregators", () => {
  const range: GridAggregator = {
    id: "range",
    accepts: "numeric",
    aggregate: (sample): AggregateValue => {
      const sorted = sample.values.toSorted((left, right) => left.compare(right));
      const low = sorted.at(LIST_SLOT_INDEX.first);
      const high = sorted.at(-1);
      return low === undefined || high === undefined ? { kind: "empty" } : { kind: "decimal", value: high.minus(low) };
    },
  };

  it("registers a custom aggregator beside the built-ins", () => {
    const registry = createAggregatorRegistry([range]);
    expect(registry.ids).toEqual([...BUILT_IN_AGGREGATOR_IDS, "range"]);
    const sample = sampleMeasure(classifyMeasure(SALES, AMOUNT));
    expect(show(computeAggregate(sample, { aggregator: "range" }, { registry }))).toBe("decimal:20.1");
    expect(show(computeAggregate(sampleMeasure(classifyMeasure([], AMOUNT)), { aggregator: "range" }, { registry }))).toBe(
      "empty",
    );
  });

  it("throws for a duplicate id, the one configuration error that throws", () => {
    expect(() => createAggregatorRegistry([{ ...range, id: "sum" }])).toThrow(DuplicateAggregatorIdError);
    expect(() => createAggregatorRegistry([range, range])).toThrow('Two aggregators share the id "range"');
  });

  it("turns a throwing custom aggregator into an error value", () => {
    const failing: GridAggregator = {
      id: "failing",
      accepts: "any",
      aggregate: (): AggregateValue => {
        throw new Error("boom");
      },
    };
    const failingWithText: GridAggregator = {
      id: "failingWithText",
      accepts: "any",
      aggregate: (): AggregateValue => {
        throw "plain text";
      },
    };
    const registry = createAggregatorRegistry([failing, failingWithText]);
    const sample = sampleMeasure(classifyMeasure(SALES, REGION));
    expect(computeAggregate(sample, { aggregator: "failing" }, { registry })).toEqual({
      kind: "error",
      code: "aggregator-failed",
      message: "boom",
    });
    expect(computeAggregate(sample, { aggregator: "failingWithText" }, { registry })).toMatchObject({ message: "plain text" });
  });
});

describe("requests", () => {
  it("fills in the defaults", () => {
    expect(resolveAggregationRequest({ aggregator: "sum" })).toEqual({
      aggregator: "sum",
      scale: DEFAULT_AGGREGATION_SCALE,
      rounding: "half-even",
      percentOf: "grand",
    });
  });

  it("checks a saved request", () => {
    expect(AggregationRequestSchema.safeParse({ aggregator: "sum", scale: 2 }).success).toBe(true);
    expect(AggregationRequestSchema.safeParse({ aggregator: "__proto__" }).success).toBe(false);
    expect(AggregationRequestSchema.safeParse({ aggregator: "sum", scale: 1000 }).success).toBe(false);
  });

  it("runs several requests on one sample", () => {
    const sample = sampleMeasure(classifyMeasure(SALES, AMOUNT));
    const entries: readonly AggregateEntry[] = aggregateSample("amount", sample, [
      { aggregator: "sum" },
      { aggregator: "count" },
    ]);
    expect(entries.map((entry) => `${entry.measure}.${entry.aggregator}=${show(entry.value)}`)).toEqual([
      "amount.sum=decimal:30.6",
      "amount.count=count:4",
    ]);
  });
});

describe("running totals by row", () => {
  it("carries the total over blank and invalid cells", () => {
    const series = runningTotals(classifyMeasure(SALES, AMOUNT)).map(show);
    expect(series).toEqual(["decimal:10.1", "decimal:30.3", "decimal:30.3", "decimal:30.4", "decimal:30.6", "decimal:30.6"]);
  });

  it("is empty before the first value, and in money for a money measure", () => {
    const series = runningTotals(classifyMeasure(SALES, MINOR), [2, 0, 99]).map(show);
    expect(series).toEqual(["empty", "money:MYR:10.10", "money:MYR:10.10"]);
  });

  it("does not exist for a category measure", () => {
    expect(runningTotals(classifyMeasure(SALES, REGION)).map(show)).toEqual(
      Array.from({ length: 6 }, () => "error:unsupported-measure"),
    );
  });
});

describe("comparing aggregates", () => {
  const two: AggregateValue = { kind: "decimal", value: decimal("2") };
  const threeMoney: AggregateValue = { kind: "money", value: Money.ofMinor(300n, MYR) };
  const count: AggregateValue = { kind: "count", value: 1 };
  const empty: AggregateValue = { kind: "empty" };
  const error: AggregateValue = { kind: "error", code: "unknown-aggregator", message: "" };

  it("orders numbers by value, and everything else last", () => {
    expect(compareAggregateValues(two, threeMoney)).toBe(-1);
    expect(compareAggregateValues(threeMoney, count)).toBe(1);
    expect(compareAggregateValues(empty, two)).toBe(1);
    expect(compareAggregateValues(two, empty)).toBe(-1);
    expect(compareAggregateValues(empty, error)).toBe(0);
  });

  it("keeps non-numbers last when sorting descending", () => {
    expect(compareAggregatesForSort(two, threeMoney, "desc")).toBe(1);
    expect(compareAggregatesForSort(two, threeMoney, "asc")).toBe(-1);
    expect(compareAggregatesForSort(empty, two, "desc")).toBe(1);
  });

  it("gives the number an aggregate stands for", () => {
    expect(aggregateValueAsDecimal(threeMoney)?.toString()).toBe("3");
    expect(aggregateValueAsDecimal(count)?.toString()).toBe("1");
    expect(aggregateValueAsDecimal({ kind: "division-by-zero" })).toBeNull();
  });
});

describe("aggregation properties", () => {
  const cell = fc.oneof(
    {
      weight: 6,
      arbitrary: fc
        .bigInt({ min: -(10n ** 15n), max: 10n ** 15n })
        .map((units) => GridDecimal.fromScaledBigInt(units, 3).toString()),
    },
    { weight: 1, arbitrary: fc.constant(null) },
    { weight: 1, arbitrary: fc.constant("not a number") },
  );
  const rowsAndPermutation = fc
    .array(cell, { maxLength: 40 })
    .chain((rows) => fc.tuple(fc.constant(rows), fc.shuffledSubarray(rows, { minLength: rows.length, maxLength: rows.length })));
  const measure: GridMeasure<string | null> = { id: "n", kind: "decimal", read: (row) => row, weight: (row) => row };
  const money: GridMeasure<string | null> = {
    id: "m",
    kind: "money",
    unit: MYR,
    read: (row) => (row === null ? null : row.replace(".", "")),
  };

  it("gives every aggregate the same result whatever the input order", () => {
    fc.assert(
      fc.property(rowsAndPermutation, ([rows, shuffled]) => {
        for (const aggregator of BUILT_IN_AGGREGATOR_IDS) {
          expect(show(single(shuffled, measure, { aggregator }))).toBe(show(single(rows, measure, { aggregator })));
          expect(show(single(shuffled, money, { aggregator }))).toBe(show(single(rows, money, { aggregator })));
        }
      }),
    );
  });

  it("sums the parts to the sum of the whole", () => {
    fc.assert(
      fc.property(fc.array(cell, { maxLength: 40 }), fc.nat({ max: 40 }), (rows, cut) => {
        const classified = classifyMeasure(rows, measure);
        const indexes = rows.map((_, index) => index);
        const left = sampleMeasure(classified, indexes.slice(0, cut));
        const right = sampleMeasure(classified, indexes.slice(cut));
        const whole = sampleMeasure(classified);
        if (left.kind !== "category" && right.kind !== "category" && whole.kind !== "category") {
          expect(sumOfSample(left).plus(sumOfSample(right)).equals(sumOfSample(whole))).toBe(true);
        }
      }),
    );
  });
});
