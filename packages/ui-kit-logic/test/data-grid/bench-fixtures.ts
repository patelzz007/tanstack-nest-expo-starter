// Shared fixtures of the data grid's benchmarks (answer 46, spec §5.11): seeded rows at the sizes the spec names (1,000,
// 10,000 and 100,000 records; 100 and 500 columns), and the catalogues and queries over them. Every value comes from a
// seeded generator, so two runs measure the same data; none of it is about a real person or company.

import type { GridFilterGroup, GridQuery } from "@repo/contracts";
import { test, type TestContext } from "vite-plus/test";

import {
  createGridFieldCatalog,
  createMemoryGridWarnings,
  type GridCellInput,
  type GridFieldCatalog,
  type GridFieldDefinition,
} from "../../src/index";

/** The row counts the spec tests at (§5.11). */
export const BENCH_ROW_COUNTS: readonly number[] = [1000, 10_000, 100_000];

/** The column counts the spec tests at (§5.11). */
export const BENCH_COLUMN_COUNTS: readonly number[] = [100, 500];

/** How long one benchmark samples for, in milliseconds, and how few runs it takes at least. Big inputs keep it short. */
export function benchOptions(rows: number): {
  readonly time: number;
  readonly iterations: number;
  readonly warmupIterations: number;
} {
  return rows >= 100_000
    ? { time: 1500, iterations: 5, warmupIterations: 1 }
    : { time: 750, iterations: 10, warmupIterations: 2 };
}

/**
 * Registers one benchmark: a test that runs `workload` through Vitest 5's `bench` fixture, sized for `rows` records. The
 * reporter prints its latency (mean, p75, p99) and throughput after the test.
 */
export function benchmark(name: string, workload: () => void | Promise<void>, rows: number): void {
  test(name, { timeout: 300_000 }, async ({ bench }: TestContext): Promise<void> => {
    await bench(name, workload).run(benchOptions(rows));
  });
}

/** A seeded pseudo-random generator (mulberry32): the same seed always gives the same sequence in [0, 1). */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** One of `values`, picked by `random`. */
function pick<TValue>(values: readonly TValue[], random: () => number, fallback: TValue): TValue {
  return values.at(Math.floor(random() * values.length)) ?? fallback;
}

const FIRST = ["Ana", "Ben", "Chen", "Dara", "Eli", "Fatimah", "Goh", "Hana", "Ivan", "Jun", "Kavya", "Lee"];
const LAST = ["Abdullah", "Brown", "Chua", "Das", "Evans", "Fong", "Gupta", "Hassan", "Ito", "Jones", "Khan", "Lim"];
export const BENCH_REGIONS: readonly string[] = ["APAC", "EMEA", "NA", "LATAM"];
export const BENCH_STATUSES: readonly string[] = ["ACTIVE", "PAUSED", "CLOSED"];
const TAGS = ["new", "vip", "late", "trial", "bulk", "export"];
/** 2026-01-01T00:00:00Z, the first `createdAt`. */
const EPOCH = Date.UTC(2026, 0, 1);
const MINUTE = 60_000;

/** One record of the benchmarks: a field of every kind the catalogue reads. */
export interface BenchRow {
  readonly id: string;
  readonly name: string;
  readonly region: string;
  readonly status: string;
  /** In minor units. */
  readonly amount: number;
  /** A decimal as text, as a money column holds it. */
  readonly price: string;
  readonly quantity: number;
  readonly score: number | null;
  readonly active: boolean;
  readonly createdAt: number;
  readonly tags: readonly string[];
}

/** `count` records, the same ones for the same seed. */
export function benchRows(count: number, seed = 46): BenchRow[] {
  const random = seededRandom(seed);
  return Array.from({ length: count }, (_, index: number): BenchRow => {
    const amount = Math.floor(random() * 1_000_000);
    return {
      id: `R-${String(index).padStart(7, "0")}`,
      name: `${pick(FIRST, random, "Ana")} ${pick(LAST, random, "Lim")}`,
      region: pick(BENCH_REGIONS, random, "APAC"),
      status: pick(BENCH_STATUSES, random, "ACTIVE"),
      amount,
      price: (amount / 100).toFixed(2),
      quantity: 1 + Math.floor(random() * 500),
      score: random() < 0.1 ? null : Math.round(random() * 1000) / 10,
      active: random() < 0.7,
      createdAt: EPOCH + index * MINUTE,
      tags: TAGS.filter((): boolean => random() < 0.2),
    };
  });
}

/** The benchmark rows' fields: text, enums, numbers, a boolean, an instant and a multi-value list. */
export const BENCH_FIELDS: readonly GridFieldDefinition<BenchRow>[] = [
  { id: "id", kind: "text", label: "Id", read: (row: BenchRow): GridCellInput => row.id, searchable: false },
  { id: "name", kind: "text", label: "Name", read: (row: BenchRow): GridCellInput => row.name },
  {
    id: "region",
    kind: "enum",
    label: "Region",
    read: (row: BenchRow): GridCellInput => row.region,
    options: BENCH_REGIONS.map((value: string) => ({ value, label: value })),
  },
  {
    id: "status",
    kind: "enum",
    label: "Status",
    read: (row: BenchRow): GridCellInput => row.status,
    options: BENCH_STATUSES.map((value: string) => ({ value, label: value })),
  },
  { id: "amount", kind: "number", label: "Amount", read: (row: BenchRow): GridCellInput => row.amount },
  { id: "quantity", kind: "number", label: "Quantity", read: (row: BenchRow): GridCellInput => row.quantity },
  { id: "score", kind: "number", label: "Score", read: (row: BenchRow): GridCellInput => row.score },
  { id: "active", kind: "boolean", label: "Active", read: (row: BenchRow): GridCellInput => row.active },
  { id: "createdAt", kind: "instant", label: "Created", read: (row: BenchRow): GridCellInput => row.createdAt },
  { id: "tags", kind: "multi", label: "Tags", read: (row: BenchRow): GridCellInput => row.tags },
];

/** The catalogue of the benchmark rows. */
export function benchCatalog(): GridFieldCatalog<BenchRow> {
  return createGridFieldCatalog(BENCH_FIELDS, createMemoryGridWarnings());
}

/** Active rows over 5,000.00 in APAC or EMEA: about one row in five matches. */
export const BENCH_FILTER: GridFilterGroup = {
  kind: "group",
  combinator: "and",
  children: [
    { kind: "condition", field: "status", operator: "eq", value: "ACTIVE" },
    { kind: "condition", field: "amount", operator: "gt", value: 500_000 },
    { kind: "condition", field: "region", operator: "in", values: ["APAC", "EMEA"] },
  ],
};

/** A query with nothing but a page of `pageSize` rows. */
export function benchQuery(parts: Partial<GridQuery> = {}): GridQuery {
  return {
    sorting: [],
    filter: null,
    search: "",
    pagination: { kind: "offset", pageIndex: 0, pageSize: 100 },
    grouping: [],
    ...parts,
  };
}

/** A record of a wide grid: an id and one number per column. */
export interface WideRow {
  readonly id: string;
  readonly values: readonly number[];
}

/** The id of the wide grid's column at `index`. */
export function wideColumnId(index: number): string {
  return `c${String(index)}`;
}

/** `count` wide records of `columns` numbers each. */
export function wideRows(count: number, columns: number, seed = 47): WideRow[] {
  const random = seededRandom(seed);
  return Array.from({ length: count }, (_, index: number): WideRow => ({
    id: `W-${String(index)}`,
    values: Array.from({ length: columns }, (): number => Math.floor(random() * 10_000)),
  }));
}

/** A catalogue of `columns` number fields over wide rows. */
export function wideCatalog(columns: number): GridFieldCatalog<WideRow> {
  return createGridFieldCatalog(
    Array.from({ length: columns }, (_, index: number): GridFieldDefinition<WideRow> => ({
      id: wideColumnId(index),
      kind: "number",
      label: `Column ${String(index)}`,
      read: (row: WideRow): GridCellInput => row.values.at(index),
    })),
    createMemoryGridWarnings(),
  );
}
