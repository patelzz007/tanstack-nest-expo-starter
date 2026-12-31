// Benchmarks of the pivot (answer 46, spec §5.11): regions down, statuses across, the exact sum and the average of a
// decimal column, at 1,000, 10,000 and 100,000 records. Results in packages/ui/docs/data-grid/PERFORMANCE.md.

import { describe } from "vite-plus/test";

import { BENCH_ROW_COUNTS, benchmark, benchRows, type BenchRow } from "../../../../test/data-grid/bench-fixtures";
import { pivotRows, type PivotField } from "../pivot";
import { PivotConfigSchema } from "../pivot-config";

const FIELDS: readonly PivotField<BenchRow>[] = [
  { id: "region", dimension: (row: BenchRow): string => row.region },
  { id: "status", dimension: (row: BenchRow): string => row.status },
  { id: "active", dimension: (row: BenchRow): string => (row.active ? "yes" : "no") },
  { id: "price", measure: { kind: "decimal", read: (row: BenchRow): string => row.price } },
];

const BY_REGION_AND_STATUS = PivotConfigSchema.parse({
  version: 1,
  rows: [{ field: "region" }, { field: "active" }],
  columns: [{ field: "status" }],
  values: [{ id: "price", field: "price", aggregations: ["sum", "average"] }],
});

for (const count of BENCH_ROW_COUNTS) {
  const rows = benchRows(count);

  describe(`pivot, ${String(count)} rows`, () => {
    benchmark(
      "region × active down, status across, decimal sum and average",
      () => void pivotRows(rows, BY_REGION_AND_STATUS, { fields: FIELDS }),
      count,
    );
  });
}
