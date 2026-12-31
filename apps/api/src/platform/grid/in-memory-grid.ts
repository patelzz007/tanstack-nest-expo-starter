// Runs a grid query on rows held in memory, in place of a database (ADR-0016): it evaluates the translated predicate
// and order, which name only fields of the catalog. A database adapter hands the same translation to Prisma instead
// (`toPrismaWhere`, `toPrismaOrderBy`); both read a query the same way, empty values included.
import type {
  GridFacet,
  GridFacetRequest,
  GridFacets,
  GridFacetValue,
  GridMatch,
  GridPage,
  GridPagination,
  GridQuery,
} from "@repo/contracts";
import { GRID_MAX_FACET_VALUES } from "@repo/contracts";

import { ApiException } from "../errors/api-exception.js";
import type { GridCatalog, GridFieldSpec, GridScalar } from "./grid-catalog.js";
import { gridCursor, queryFingerprint, readGridCursor } from "./grid-cursor.js";
import { type GridOrder, type GridOrderKey, translateSorting } from "./grid-order.js";
import { type GridPredicate, type GridTranslation, translateMatch } from "./grid-predicate.js";

/** A test of a row, compiled once for a query. */
export type RowTest<TRow> = (row: TRow) => boolean;

/** As a person sorts text: capitals make no difference, and 9 comes before 10. The language is fixed, as the todos' is. */
const { compare: compareText } = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

const INVALID_QUERY = "The grid query is not valid";

/** The value of a translation, or a validation error with its problems. */
export function orRefuse<TValue>(translation: GridTranslation<TValue>): TValue {
  if (!translation.ok) throw new ApiException("VALIDATION_FAILED", INVALID_QUERY, translation.errors);
  return translation.value;
}

/** The field a translated query names. It is always in the catalog, because the translation checked it. */
function specOf<TRow>(catalog: GridCatalog<TRow>, field: string): GridFieldSpec<TRow> {
  const spec = catalog.fields.get(field);
  if (spec === undefined) throw new Error(`The grid catalog has no field ${field}`);

  return spec;
}

/** Orders two non-empty values of a field, the lowest first. */
function compareValues<TRow>(spec: GridFieldSpec<TRow>, left: GridScalar, right: GridScalar): number {
  return spec.kind === "text" ? compareText(String(left), String(right)) : Math.sign(Number(left) - Number(right));
}

/** Orders two different texts by their code units, which never ties them. */
function compareCodeUnits(left: string, right: string): number {
  return left < right ? -1 : 1;
}

/** The test of a predicate, compiled once, so that a row is tested without walking the predicate again. */
export function compilePredicate<TRow>(predicate: GridPredicate, catalog: GridCatalog<TRow>): RowTest<TRow> {
  switch (predicate.kind) {
    case "all":
      return (): boolean => true;
    case "and": {
      const tests = predicate.children.map((child: GridPredicate): RowTest<TRow> => compilePredicate(child, catalog));
      return (row: TRow): boolean => tests.every((test: RowTest<TRow>): boolean => test(row));
    }
    case "or": {
      const tests = predicate.children.map((child: GridPredicate): RowTest<TRow> => compilePredicate(child, catalog));
      return (row: TRow): boolean => tests.some((test: RowTest<TRow>): boolean => test(row));
    }
    case "not": {
      const test = compilePredicate(predicate.child, catalog);
      return (row: TRow): boolean => !test(row);
    }
    case "null": {
      const { read } = specOf(catalog, predicate.field);
      return (row: TRow): boolean => read(row) === null;
    }
    case "in": {
      const { read } = specOf(catalog, predicate.field);
      const values = new Set<GridScalar>(predicate.values);
      return (row: TRow): boolean => values.has(read(row));
    }
    case "text": {
      const { read } = specOf(catalog, predicate.field);
      const { op } = predicate;
      const wanted = predicate.value.toLowerCase();
      return (row: TRow): boolean => {
        const value = read(row);
        if (value === null) return false;
        const text = String(value).toLowerCase();
        if (op === "contains") return text.includes(wanted);
        return op === "startsWith" ? text.startsWith(wanted) : text.endsWith(wanted);
      };
    }
    case "compare": {
      const spec = specOf(catalog, predicate.field);
      const { op, value: wanted } = predicate;
      if (op === "equals") return (row: TRow): boolean => spec.read(row) === wanted;
      const accepts = {
        lt: (sign: number): boolean => sign < 0,
        lte: (sign: number): boolean => sign <= 0,
        gt: (sign: number): boolean => sign > 0,
        gte: (sign: number): boolean => sign >= 0,
      }[op];
      return (row: TRow): boolean => {
        const value = spec.read(row);
        return value !== null && accepts(compareValues(spec, value, wanted));
      };
    }
  }
}

/** The sort values of a row, in the order's fields. */
export function sortKeyOf<TRow>(order: GridOrder, catalog: GridCatalog<TRow>): (row: TRow) => GridScalar[] {
  const readers = order.map((key: GridOrderKey): GridFieldSpec<TRow>["read"] => specOf(catalog, key.field).read);
  return (row: TRow): GridScalar[] => readers.map((read: GridFieldSpec<TRow>["read"]): GridScalar => read(row));
}

/** Orders two rows by their sort values. Empty values go first or last whatever the direction. */
export function compareSortKeys<TRow>(
  order: GridOrder,
  catalog: GridCatalog<TRow>,
): (left: readonly GridScalar[], right: readonly GridScalar[]) => number {
  const keys = order.map((key: GridOrderKey): { key: GridOrderKey; spec: GridFieldSpec<TRow> } => ({
    key,
    spec: specOf(catalog, key.field),
  }));

  return (left: readonly GridScalar[], right: readonly GridScalar[]): number => {
    for (const [index, { key, spec }] of keys.entries()) {
      const [a = null, b = null] = [left.at(index), right.at(index)];
      if (a === b) continue;
      if (a === null || b === null) return (a === null) === (key.nulls === "first") ? -1 : 1;
      // The unique field orders by code unit, so that no two ids tie, as they could in the order a person reads.
      const sign =
        spec === catalog.idField && spec.kind === "text" ? compareCodeUnits(String(a), String(b)) : compareValues(spec, a, b);
      if (sign !== 0) return key.direction === "asc" ? sign : -sign;
    }
    return 0;
  };
}

/** A row with its sort values, so that they are read once. */
interface KeyedRow<TRow> {
  readonly row: TRow;
  readonly key: readonly GridScalar[];
}

/** The rows a match matches, in an order. */
function sortedMatches<TRow>(
  rows: readonly TRow[],
  catalog: GridCatalog<TRow>,
  predicate: GridPredicate,
  order: GridOrder,
): KeyedRow<TRow>[] {
  const test = compilePredicate(predicate, catalog);
  const keyOf = sortKeyOf(order, catalog);
  const compare = compareSortKeys(order, catalog);
  const matches = rows.filter(test).map((row: TRow): KeyedRow<TRow> => ({ row, key: keyOf(row) }));
  matches.sort((left: KeyedRow<TRow>, right: KeyedRow<TRow>): number => compare(left.key, right.key));

  return matches;
}

/** The rows a match matches, in the order the sorting asks for. Fails as invalid input for a field the catalog lacks. */
export function selectRows<TRow>(
  rows: readonly TRow[],
  catalog: GridCatalog<TRow>,
  request: GridMatch & Pick<GridQuery, "sorting">,
  path: string,
): TRow[] {
  const predicate = orRefuse(translateMatch(request, catalog, path));
  const order = orRefuse(translateSorting(request.sorting, catalog, `${path}.sorting`));

  return sortedMatches(rows, catalog, predicate, order).map(({ row }: KeyedRow<TRow>): TRow => row);
}

/** How many sorted matches come before the page that a cursor asks for. */
function startAfterCursor<TRow>(
  matches: readonly KeyedRow<TRow>[],
  catalog: GridCatalog<TRow>,
  order: GridOrder,
  cursor: string,
  fingerprint: string,
  path: string,
): number {
  const position = readGridCursor(cursor, fingerprint, path);
  let key: readonly GridScalar[];
  if (position.kind === "key") {
    key = position.key;
  } else {
    const { read } = catalog.idField;
    const last = matches.find(({ row }: KeyedRow<TRow>): boolean => read(row) === position.after);
    if (last === undefined) {
      throw new ApiException("VALIDATION_FAILED", "The cursor is not valid", {
        [path]: ["The row this page ended at is gone. Start again from the first page"],
      });
    }
    key = last.key;
  }

  const compare = compareSortKeys(order, catalog);
  const start = matches.findIndex((match: KeyedRow<TRow>): boolean => compare(match.key, key) > 0);
  return start === -1 ? matches.length : start;
}

/** The page of the sorted matches that the pagination asks for. */
function pageOf<TRow>(
  matches: readonly KeyedRow<TRow>[],
  catalog: GridCatalog<TRow>,
  order: GridOrder,
  pagination: GridPagination,
  fingerprint: string,
): GridPage<TRow> {
  const total = matches.length;
  if (pagination.kind === "offset") {
    const start = pagination.pageIndex * pagination.pageSize;
    const rows = matches.slice(start, start + pagination.pageSize).map(({ row }: KeyedRow<TRow>): TRow => row);
    return { rows, total, nextCursor: null };
  }

  const { cursor, pageSize } = pagination;
  const start = cursor === null ? 0 : startAfterCursor(matches, catalog, order, cursor, fingerprint, "body.pagination.cursor");
  const page = matches.slice(start, start + pageSize);
  const last = page.at(-1);
  const hasMore = start + pageSize < total;
  const nextCursor = last === undefined || !hasMore ? null : gridCursor(fingerprint, last.key, catalog.idField.read(last.row));

  return { rows: page.map(({ row }: KeyedRow<TRow>): TRow => row), total, nextCursor };
}

/**
 * One page of the rows a grid query asks for, with the total count (spec §5.2). The rows are sorted and filtered here;
 * grouping is the client's, so a query that groups is refused. Fails as invalid input, by field, for anything the
 * catalog does not allow.
 */
export function pageRows<TRow>(rows: readonly TRow[], catalog: GridCatalog<TRow>, query: GridQuery): GridPage<TRow> {
  if (query.grouping.length > 0) {
    throw new ApiException("VALIDATION_FAILED", INVALID_QUERY, {
      "body.grouping": ["This grid groups the rows it shows itself"],
    });
  }
  const predicate = orRefuse(translateMatch(query, catalog, "body"));
  const order = orRefuse(translateSorting(query.sorting, catalog, "body.sorting"));
  const matches = sortedMatches(rows, catalog, predicate, order);

  return pageOf(
    matches,
    catalog,
    order,
    query.pagination,
    queryFingerprint(order, { filter: query.filter, search: query.search }),
  );
}

/** Orders two counted values: the most frequent first, then by value, empty last. */
function byFrequency(left: GridFacetValue, right: GridFacetValue): number {
  if (left.count !== right.count) return right.count - left.count;
  if (left.value === null || right.value === null) return Number(left.value === null) - Number(right.value === null);
  return compareText(String(left.value), String(right.value));
}

/** The values of one field among the rows, with their counts. */
function facetOf<TRow>(rows: readonly TRow[], spec: GridFieldSpec<TRow>): GridFacet {
  const counts = new Map<GridScalar, number>();
  for (const row of rows) {
    const value = spec.read(row);
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  const values = [...counts].map(([value, count]: [GridScalar, number]): GridFacetValue => ({ value, count }));
  values.sort(byFrequency);
  const listed = values.slice(0, GRID_MAX_FACET_VALUES);
  const otherCount = values
    .slice(GRID_MAX_FACET_VALUES)
    .reduce((sum: number, { count }: GridFacetValue): number => sum + count, 0);

  return { field: spec.name, values: listed, otherCount };
}

/** How often each value of some fields occurs among the rows a match matches (FIL-010, FIL-011). */
export function facetRows<TRow>(rows: readonly TRow[], catalog: GridCatalog<TRow>, request: GridFacetRequest): GridFacets {
  const predicate = translateMatch(request.match, catalog, "body.match");
  const unknown = request.fields.filter((field: string): boolean => !catalog.fields.has(field));
  if (!predicate.ok || unknown.length > 0) {
    const errors = predicate.ok ? {} : predicate.errors;
    throw new ApiException("VALIDATION_FAILED", INVALID_QUERY, {
      ...errors,
      ...(unknown.length > 0
        ? { "body.fields": unknown.map((field: string): string => `No column ${field} can be counted`) }
        : {}),
    });
  }
  const test = compilePredicate(predicate.value, catalog);
  const matching = rows.filter(test);

  return {
    facets: request.fields.map((field: string): GridFacet => facetOf(matching, specOf(catalog, field))),
  };
}
