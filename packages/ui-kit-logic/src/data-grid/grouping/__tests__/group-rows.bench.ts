// Benchmarks of aggregation and grouping with exact decimals (big.js through GridDecimal; answer 46, spec §5.11): the
// grand total of a decimal column, and a two-level grouping with sums, averages and counts, at 1,000, 10,000 and
// 100,000 records. Results in packages/ui/docs/data-grid/PERFORMANCE.md.

import { describe } from "vite-plus/test";

import { BENCH_ROW_COUNTS, benchmark, benchRows, type BenchRow } from "../../../../test/data-grid/bench-fixtures";
import { aggregateRows } from "../../aggregation/aggregate";
import type { GridMeasure } from "../../aggregation/measure";
import { groupRows, type GroupLevel } from "../group-rows";

const PRICE: GridMeasure<BenchRow> = { id: "price", kind: "decimal", read: (row: BenchRow): string => row.price };
const AMOUNT: GridMeasure<BenchRow> = {
  id: "amount",
  kind: "money",
  unit: { code: "MYR", exponent: 2 },
  read: (row: BenchRow): number => row.amount,
};
const BY_REGION: GroupLevel<BenchRow> = { field: "region", key: (row: BenchRow): string => row.region };
const BY_STATUS: GroupLevel<BenchRow> = { field: "status", key: (row: BenchRow): string => row.status };

for (const count of BENCH_ROW_COUNTS) {
  const rows = benchRows(count);

  describe(`aggregation and grouping, ${String(count)} rows`, () => {
    benchmark(
      "sum, average, min, max of a decimal column",
      () => {
        aggregateRows(rows, PRICE, [
          { aggregator: "sum" },
          { aggregator: "average" },
          { aggregator: "min" },
          { aggregator: "max" },
        ]);
      },
      count,
    );
    benchmark(
      "group by region, then status: decimal sum and average, money sum, count",
      () => {
        groupRows(rows, {
          levels: [BY_REGION, BY_STATUS],
          measures: [
            { measure: PRICE, aggregations: [{ aggregator: "sum" }, { aggregator: "average" }] },
            { measure: AMOUNT, aggregations: [{ aggregator: "sum" }, { aggregator: "count" }] },
          ],
        });
      },
      count,
    );
  });
}
