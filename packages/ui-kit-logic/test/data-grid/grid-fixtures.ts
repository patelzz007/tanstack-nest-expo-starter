// Shared fixtures of the data grid's query tests: a catalogue with a field of every kind, sample rows, and fast-check
// arbitraries for conditions, filter trees and whole queries that are valid for that catalogue.

import type { GridFilterCondition, GridFilterGroup, GridFilterNode, GridPagination, GridQuery, GridSort } from "@repo/contracts";
import * as fc from "fast-check";

import {
  createGridFieldCatalog,
  createMemoryGridWarnings,
  type GridCellInput,
  type GridFieldCatalog,
  type GridFieldDefinition,
} from "../../src/index";

/** A row with a field of every kind. Any field may be missing. */
export interface SampleRow {
  readonly id: string;
  readonly title?: string | null;
  readonly revenue?: number | null;
  readonly done?: boolean | null;
  readonly createdAt?: number | null;
  readonly due?: string | null;
  readonly status?: string | null;
  readonly tags?: readonly string[] | null;
}

export const SAMPLE_FIELDS: readonly GridFieldDefinition<SampleRow>[] = [
  { id: "title", kind: "text", label: "Title", read: (row: SampleRow): GridCellInput => row.title },
  { id: "revenue", kind: "number", label: "Revenue", read: (row: SampleRow): GridCellInput => row.revenue },
  { id: "done", kind: "boolean", label: "Done", read: (row: SampleRow): GridCellInput => row.done },
  { id: "createdAt", kind: "instant", label: "Created", read: (row: SampleRow): GridCellInput => row.createdAt },
  { id: "due", kind: "date", label: "Due", read: (row: SampleRow): GridCellInput => row.due },
  {
    id: "status",
    kind: "enum",
    label: "Status",
    read: (row: SampleRow): GridCellInput => row.status,
    options: [
      { value: "ACTIVE", label: "Active" },
      { value: "PAUSED", label: "Paused" },
    ],
  },
  { id: "tags", kind: "multi", label: "Tags", read: (row: SampleRow): GridCellInput => row.tags },
];

/** A catalogue of the sample fields. */
export function sampleCatalog(): GridFieldCatalog<SampleRow> {
  return createGridFieldCatalog(SAMPLE_FIELDS, createMemoryGridWarnings());
}

const TITLES = ["", "Milk", "milk", "Émile", "bread", "Bread rolls"];
const STATUSES = ["ACTIVE", "PAUSED", "CLOSED"];
const TAGS = ["x", "y", "z"];
const DAYS = ["2026-12-31", "2027-01-01", "2027-02-01"];

/** Rows drawn from small domains, so random filters match some rows and miss others. */
export const sampleRowArbitrary: fc.Arbitrary<SampleRow> = fc.record({
  id: fc.uuid(),
  title: fc.option(fc.constantFrom(...TITLES), { nil: null }),
  revenue: fc.option(fc.integer({ min: -2, max: 3 }), { nil: null }),
  done: fc.option(fc.boolean(), { nil: null }),
  createdAt: fc.option(fc.integer({ min: 0, max: 4 }), { nil: null }),
  due: fc.option(fc.constantFrom(...DAYS), { nil: null }),
  status: fc.option(fc.constantFrom(...STATUSES), { nil: null }),
  tags: fc.option(fc.subarray(TAGS), { nil: null }),
});

/** The empty and non-empty tests of a field. */
const emptiness = (field: string): fc.Arbitrary<GridFilterCondition> =>
  fc.constantFrom<GridFilterCondition>(
    { kind: "condition", field, operator: "isEmpty" },
    { kind: "condition", field, operator: "isNotEmpty" },
  );

const number = fc.integer({ min: -2, max: 3 });

/** A condition that suits its field's kind, over the sample fields. */
export const sampleConditionArbitrary: fc.Arbitrary<GridFilterCondition> = fc.oneof(
  fc.record({
    kind: fc.constant("condition"),
    field: fc.constant("title"),
    operator: fc.constantFrom("contains", "notContains", "startsWith", "endsWith"),
    value: fc.constantFrom("mil", "BREAD", "e", "émile"),
  }),
  fc.record({
    kind: fc.constant("condition"),
    field: fc.constant("title"),
    operator: fc.constantFrom("eq", "neq"),
    value: fc.constantFrom(...TITLES),
  }),
  fc.record({
    kind: fc.constant("condition"),
    field: fc.constantFrom("revenue", "createdAt"),
    operator: fc.constantFrom("eq", "neq", "lt", "lte", "gt", "gte"),
    value: number,
  }),
  fc.tuple(number, number).map(([from, to]): GridFilterCondition => ({
    kind: "condition",
    field: "revenue",
    operator: "between",
    from: Math.min(from, to),
    to: Math.max(from, to),
  })),
  fc.record({
    kind: fc.constant("condition"),
    field: fc.constant("revenue"),
    operator: fc.constantFrom("in", "notIn"),
    values: fc.uniqueArray(number, { minLength: 1, maxLength: 3 }),
  }),
  fc.record({
    kind: fc.constant("condition"),
    field: fc.constant("done"),
    operator: fc.constantFrom("eq", "neq"),
    value: fc.boolean(),
  }),
  fc.record({
    kind: fc.constant("condition"),
    field: fc.constant("due"),
    operator: fc.constantFrom("eq", "lt", "gte"),
    value: fc.constantFrom(...DAYS),
  }),
  fc.record({
    kind: fc.constant("condition"),
    field: fc.constantFrom("status", "tags"),
    operator: fc.constantFrom("in", "notIn"),
    values: fc.uniqueArray(fc.constantFrom(...STATUSES, ...TAGS), { minLength: 1, maxLength: 3 }),
  }),
  fc.constantFrom("title", "revenue", "done", "createdAt", "due", "status", "tags").chain(emptiness),
);

/** A filter group of at most `depth` levels (the group itself is the first). */
export function sampleGroupArbitrary(depth: number): fc.Arbitrary<GridFilterGroup> {
  const child: fc.Arbitrary<GridFilterNode> =
    depth <= 1
      ? sampleConditionArbitrary
      : fc.oneof({ weight: 3, arbitrary: sampleConditionArbitrary }, { weight: 1, arbitrary: sampleGroupArbitrary(depth - 1) });
  return fc.record({
    kind: fc.constant("group"),
    combinator: fc.constantFrom("and", "or"),
    children: fc.array(child, { minLength: 1, maxLength: 4 }),
  });
}

const sortArbitrary: fc.Arbitrary<GridSort> = fc.record({
  field: fc.constantFrom("title", "revenue", "done", "createdAt", "due", "status"),
  direction: fc.constantFrom("asc", "desc"),
  nulls: fc.constantFrom("first", "last"),
});

const paginationArbitrary: fc.Arbitrary<GridPagination> = fc.record({
  kind: fc.constant("offset"),
  pageIndex: fc.integer({ min: 0, max: 50 }),
  pageSize: fc.integer({ min: 1, max: 1000 }),
});

/** A whole query that is valid for the sample catalogue, paged by offset. */
export const sampleQueryArbitrary: fc.Arbitrary<GridQuery> = fc.record({
  sorting: fc.uniqueArray(sortArbitrary, { maxLength: 3, selector: (sort: GridSort): string => sort.field }),
  filter: fc.option(sampleGroupArbitrary(4), { nil: null }),
  search: fc.string({ maxLength: 20 }),
  pagination: paginationArbitrary,
  grouping: fc.uniqueArray(fc.constantFrom("status", "done", "due"), { maxLength: 2 }),
});
