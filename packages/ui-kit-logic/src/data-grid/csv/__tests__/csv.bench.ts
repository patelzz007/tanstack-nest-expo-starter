// Benchmarks of the CSV engine (answer 46, spec §5.11): parsing and writing 1,000, 10,000 and 100,000 records of ten
// columns, in one piece and in chunks (64 KiB pushes into the streaming parser; blocks of 1,000 records out of the
// writer, as an export streams them). Results in packages/ui/docs/data-grid/PERFORMANCE.md.

import { describe } from "vite-plus/test";

import { BENCH_ROW_COUNTS, benchmark, benchRows, type BenchRow } from "../../../../test/data-grid/bench-fixtures";
import type { CsvCell } from "../csv-options";
import { createCsvParser, parseCsv } from "../csv-parser";
import { writeCsv } from "../csv-writer";
import { parseOptions, writeOptions } from "./csv-test-options";

const HEADER: readonly CsvCell[] = [
  "id",
  "name",
  "region",
  "status",
  "amount",
  "price",
  "quantity",
  "score",
  "active",
  "createdAt",
];
const CHUNK = 64 * 1024;
const BLOCK = 1000;
const PARSE = parseOptions({ header: true });
const WRITE = writeOptions();
const WRITE_BLOCK = writeOptions({ trailingNewline: true });

/** A record as CSV cells. */
function cellsOf(row: BenchRow): CsvCell[] {
  return [row.id, row.name, row.region, row.status, row.amount, row.price, row.quantity, row.score, row.active, row.createdAt];
}

/** `text` cut into chunks of `size` characters. */
function chunksOf(text: string, size: number): string[] {
  return Array.from({ length: Math.ceil(text.length / size) }, (_, index: number): string =>
    text.slice(index * size, (index + 1) * size),
  );
}

for (const count of BENCH_ROW_COUNTS) {
  const rows = benchRows(count).map(cellsOf);
  const text = writeCsv({ header: HEADER, rows }, WRITE);
  const chunks = chunksOf(text, CHUNK);

  describe(`CSV, ${String(count)} rows (${String(Math.round(text.length / 1024))} KiB)`, () => {
    benchmark("parse in one piece", () => void parseCsv(text, PARSE), count);
    benchmark(
      "parse in 64 KiB chunks (streaming parser)",
      () => {
        const parser = createCsvParser(PARSE);
        for (const chunk of chunks) parser.push(chunk);
        parser.end();
      },
      count,
    );
    benchmark("write in one piece", () => void writeCsv({ header: HEADER, rows }, WRITE), count);
    benchmark(
      "write in blocks of 1,000 records",
      () => {
        const parts = [writeCsv({ header: HEADER, rows: [] }, WRITE_BLOCK)];
        for (let start = 0; start < rows.length; start += BLOCK) {
          parts.push(writeCsv({ rows: rows.slice(start, start + BLOCK) }, WRITE_BLOCK));
        }
        void parts.join("");
      },
      count,
    );
  });
}
