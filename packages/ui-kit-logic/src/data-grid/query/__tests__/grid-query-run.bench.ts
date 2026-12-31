// Benchmarks of the client query (answer 46, spec §5.11): filter, search, sort and a whole page over rows held in memory,
// at 1,000, 10,000 and 100,000 records, and a filter and a sort over 100 and 500 columns. `pnpm bench` runs them; the
// results are in packages/ui/docs/data-grid/PERFORMANCE.md.

import { describe } from "vite-plus/test";

import {
  BENCH_COLUMN_COUNTS,
  BENCH_FILTER,
  BENCH_ROW_COUNTS,
  benchCatalog,
  benchmark,
  benchQuery,
  benchRows,
  wideCatalog,
  wideColumnId,
  wideRows,
} from "../../../../test/data-grid/bench-fixtures";
import { matchGridRows, runGridQuery } from "../grid-query-run";

const catalog = benchCatalog();

for (const count of BENCH_ROW_COUNTS) {
  const rows = benchRows(count);

  describe(`client query, ${String(count)} rows`, () => {
    benchmark(
      "filter (3 conditions)",
      () => {
        matchGridRows(rows, { filter: BENCH_FILTER, search: "", sorting: [] }, catalog);
      },
      count,
    );
    benchmark(
      "search (one word, every searchable field)",
      () => {
        matchGridRows(rows, { filter: null, search: "chen", sorting: [] }, catalog);
      },
      count,
    );
    benchmark(
      "sort (enum asc, then number desc)",
      () => {
        matchGridRows(
          rows,
          {
            filter: null,
            search: "",
            sorting: [
              { field: "region", direction: "asc", nulls: "last" },
              { field: "amount", direction: "desc", nulls: "last" },
            ],
          },
          catalog,
        );
      },
      count,
    );
    benchmark(
      "page of 100 (filter, search, sort, page)",
      () => {
        runGridQuery(
          rows,
          benchQuery({ filter: BENCH_FILTER, search: "a", sorting: [{ field: "createdAt", direction: "desc", nulls: "last" }] }),
          catalog,
        );
      },
      count,
    );
  });
}

for (const columns of BENCH_COLUMN_COUNTS) {
  const count = 10_000;
  const rows = wideRows(count, columns);
  const wide = wideCatalog(columns);
  const last = wideColumnId(columns - 1);

  describe(`client query, ${String(count)} rows × ${String(columns)} columns`, () => {
    benchmark(
      "filter on the last column",
      () => {
        matchGridRows(
          rows,
          {
            filter: {
              kind: "group",
              combinator: "and",
              children: [{ kind: "condition", field: last, operator: "gt", value: 5000 }],
            },
            search: "",
            sorting: [],
          },
          wide,
        );
      },
      count,
    );
    benchmark(
      "sort on the last column",
      () => {
        matchGridRows(rows, { filter: null, search: "", sorting: [{ field: last, direction: "asc", nulls: "last" }] }, wide);
      },
      count,
    );
    benchmark("build the field catalogue", () => void wideCatalog(columns), count);
  });
}
