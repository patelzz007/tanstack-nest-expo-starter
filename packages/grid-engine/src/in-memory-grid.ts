// Runs a grid query on rows held in memory, in place of a database (ADR-0016): it evaluates the translated predicate
// and order, which name only fields of the catalog. A database adapter hands the same translation to Prisma instead
// (`toPrismaWhere`, `toPrismaOrderBy`); both read a query the same way, empty values included.
import type {
  GridFacet,
  GridFacetRequest,
  GridFacets,
  GridFacetValue,
  GridFilterGroup,
  GridFilterNode,
  GridMatch,
  GridPage,
  GridPagination,
  GridQuery,
  GridTreeQuery,
} from "@repo/contracts";
import { GRID_MAX_FACET_VALUES } from "@repo/contracts";

import type { GridCatalog, GridFieldSpec, GridScalar } from "./grid-catalog.js";
import { gridCursor, queryFingerprint, readGridCursor } from "./grid-cursor.js";
import { type GridOrder, type GridOrderKey, translateSorting } from "./grid-order.js";
import { type GridPredicate, type GridTextOp, type GridTranslation, translateMatch } from "./grid-predicate.js";
import { GridRefusal } from "./grid-refusal.js";
import { matchTest, treeLevel } from "./grid-tree.js";

/** A test of a row, compiled once for a query. */
export type RowTest<TRow> = (row: TRow) => boolean;

/** As a person sorts text: capitals make no difference, and 9 comes before 10. The language is fixed, as the todos' is. */
const { compare: compareText } = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

const INVALID_QUERY = "The grid query is not valid";

/** The value of a translation, or a validation error with its problems. */
export function orRefuse<TValue>(translation: GridTranslation<TValue>): TValue {
  if (!translation.ok) throw new GridRefusal(INVALID_QUERY, translation.errors);
  return translation.value;
}

/** The field a translated query names. It is always in the catalog, because the translation checked it. */
function specOf<TRow>(catalog: GridCatalog<TRow>, field: string): GridFieldSpec<TRow> {
  const spec = catalog.fields.get(field);
  if (spec === undefined) throw new Error(`The grid catalog has no field ${field}`);

  return spec;
}

/** Orders two texts by their code units: a calendar day (`YYYY-MM-DD`) so sorts by date. */
function compareCodeUnits(left: string, right: string): number {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

/** Orders two non-empty values of a field, the lowest first. */
function compareValues<TRow>(spec: GridFieldSpec<TRow>, left: GridScalar, right: GridScalar): number {
  if (spec.kind === "date") return compareCodeUnits(String(left), String(right));
  return spec.kind === "text" ? compareText(String(left), String(right)) : Math.sign(Number(left) - Number(right));
}

/** The values of a multi field in a row; `null` for a field of another kind, which has one value. */
function listOf<TRow>(spec: GridFieldSpec<TRow>): ((row: TRow) => readonly string[]) | null {
  return spec.readList ?? null;
}

/** Whether a text passes a text test, without regard to capitals. */
function textMatches(op: GridTextOp, text: string, wanted: string): boolean {
  const folded = text.toLowerCase();
  if (op === "contains") return folded.includes(wanted);
  return op === "startsWith" ? folded.startsWith(wanted) : folded.endsWith(wanted);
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
      const spec = specOf(catalog, predicate.field);
      const list = listOf(spec);
      // A multi field is empty when its list is.
      if (list !== null) return (row: TRow): boolean => list(row).length === 0;
      return (row: TRow): boolean => spec.read(row) === null;
    }
    case "in": {
      const spec = specOf(catalog, predicate.field);
      const values = new Set<GridScalar>(predicate.values);
      const list = listOf(spec);
      // A multi field is in the values when it holds at least one of them.
      if (list !== null) return (row: TRow): boolean => list(row).some((value: string): boolean => values.has(value));
      return (row: TRow): boolean => values.has(spec.read(row));
    }
    case "text": {
      const spec = specOf(catalog, predicate.field);
      const { op } = predicate;
      const wanted = predicate.value.toLowerCase();
      const list = listOf(spec);
      // The search finds a multi field when one of its values has the text.
      if (list !== null) {
        return (row: TRow): boolean => list(row).some((value: string): boolean => textMatches(op, value, wanted));
      }
      return (row: TRow): boolean => {
        const value = spec.read(row);
        return value !== null && textMatches(op, String(value), wanted);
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

/** Some rows with their sort values, in an order. */
function sortedRows<TRow>(rows: readonly TRow[], catalog: GridCatalog<TRow>, order: GridOrder): KeyedRow<TRow>[] {
  const keyOf = sortKeyOf(order, catalog);
  const compare = compareSortKeys(order, catalog);
  const keyed = rows.map((row: TRow): KeyedRow<TRow> => ({ row, key: keyOf(row) }));
  keyed.sort((left: KeyedRow<TRow>, right: KeyedRow<TRow>): number => compare(left.key, right.key));

  return keyed;
}

/** The rows a match matches, in an order. */
function sortedMatches<TRow>(
  rows: readonly TRow[],
  catalog: GridCatalog<TRow>,
  predicate: GridPredicate,
  order: GridOrder,
): KeyedRow<TRow>[] {
  return sortedRows(rows.filter(compilePredicate(predicate, catalog)), catalog, order);
}

/** The first field a filter reads that the catalog cannot filter by, or `null` when it can read every one. */
export function unreadableField<TRow>(filter: GridFilterNode | null, catalog: GridCatalog<TRow>): string | null {
  if (filter === null) return null;
  if (filter.kind === "condition") return catalog.fields.has(filter.field) ? null : filter.field;
  for (const child of filter.children) {
    const field = unreadableField(child, catalog);
    if (field !== null) return field;
  }
  return null;
}

/**
 * The rows a match matches, in the order the sorting asks for: the rows a bulk change reaches. Fails as invalid input
 * for a field the catalog lacks; a filter on a column it cannot filter by is refused as an unreadable match, naming it.
 */
export function selectRows<TRow>(
  rows: readonly TRow[],
  catalog: GridCatalog<TRow>,
  request: GridMatch & Pick<GridQuery, "sorting">,
  path: string,
): TRow[] {
  const translated = translateMatch(request, catalog, path);
  if (!translated.ok) {
    const field = unreadableField(request.filter, catalog);
    if (field !== null) {
      throw new GridRefusal(
        `The rows could not be found: the filter on ${field} cannot be read here. Clear that filter and try again`,
        translated.errors,
        { code: "unreadable-match", field },
      );
    }
  }
  const predicate = orRefuse(translated);
  const order = orRefuse(translateSorting(request.sorting, catalog, `${path}.sorting`));
  const test = matchTest(rows, catalog, compilePredicate(predicate, catalog), request.treeMatch);

  return sortedRows(rows.filter(test), catalog, order).map(({ row }: KeyedRow<TRow>): TRow => row);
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
      throw new GridRefusal("The cursor is not valid", {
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
 * One level of tree rows (#51, D3): the rows under the query's parent, or the top level, that stay under its filter and
 * search, sorted within the level and paged, each with its node.
 */
function pageTreeLevel<TRow>(
  rows: readonly TRow[],
  catalog: GridCatalog<TRow>,
  query: GridTreeQuery,
  predicate: GridPredicate,
  order: GridOrder,
): GridPage<TRow> {
  const parentId = query.parentId ?? null;
  const { treeMatch } = query;
  const test = predicate.kind === "all" ? null : compilePredicate(predicate, catalog);
  const level = treeLevel(rows, catalog, test, parentId, treeMatch);
  const match =
    treeMatch === undefined
      ? { filter: query.filter, search: query.search }
      : { filter: query.filter, search: query.search, treeMatch };
  const page = pageOf(
    sortedRows(level.rows, catalog, order),
    catalog,
    order,
    query.pagination,
    queryFingerprint(order, match, parentId),
  );

  return { ...page, tree: page.rows.map(level.nodeOf) };
}

/**
 * One page of the rows a grid query asks for, with the total count (spec §5.2). The rows are sorted and filtered here;
 * grouping is the client's, so a query that groups is refused. Over tree rows (a catalog with a parent field) the page
 * is one level, the top or the one under `parentId`, and says each row's node; a parent asked of rows that form no
 * tree is refused. Fails as invalid input, by field, for anything the catalog does not allow.
 */
export function pageRows<TRow>(rows: readonly TRow[], catalog: GridCatalog<TRow>, query: GridTreeQuery): GridPage<TRow> {
  if (query.grouping.length > 0) {
    throw new GridRefusal(INVALID_QUERY, {
      "body.grouping": ["This grid groups the rows it shows itself"],
    });
  }
  const tree = catalog.parentField !== undefined;
  if (!tree && query.parentId !== undefined && query.parentId !== null) {
    throw new GridRefusal(INVALID_QUERY, { "body.parentId": ["These rows form no tree"] });
  }
  const predicate = orRefuse(translateMatch(query, catalog, "body"));
  const order = orRefuse(translateSorting(query.sorting, catalog, "body.sorting"));
  if (tree) return pageTreeLevel(rows, catalog, query, predicate, order);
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

/** The values a row counts for in a facet: a multi field's each value, or empty for an empty list; else its one value. */
function countedValues<TRow>(spec: GridFieldSpec<TRow>): (row: TRow) => readonly GridScalar[] {
  const list = listOf(spec);
  if (list === null) return (row: TRow): readonly GridScalar[] => [spec.read(row)];
  return (row: TRow): readonly GridScalar[] => {
    const values = list(row);
    return values.length === 0 ? [null] : [...new Set(values)];
  };
}

/**
 * The values of one field among the rows, with their counts. A multi field counts each of its values, as the client's
 * facets did, so the counts of its values may add up to more than the rows.
 */
function facetOf<TRow>(rows: readonly TRow[], spec: GridFieldSpec<TRow>): GridFacet {
  const counts = new Map<GridScalar, number>();
  const valuesOf = countedValues(spec);
  for (const row of rows) {
    for (const value of valuesOf(row)) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  const values = [...counts].map(([value, count]: [GridScalar, number]): GridFacetValue => ({ value, count }));
  values.sort(byFrequency);
  const listed = values.slice(0, GRID_MAX_FACET_VALUES);
  const otherCount = values
    .slice(GRID_MAX_FACET_VALUES)
    .reduce((sum: number, { count }: GridFacetValue): number => sum + count, 0);

  return { field: spec.name, values: listed, otherCount };
}

/** Whether a filter node tests `field` and nothing else. */
function onlyOn(node: GridFilterNode, field: string): boolean {
  return node.kind === "group"
    ? node.children.every((child: GridFilterNode): boolean => onlyOn(child, field))
    : node.field === field;
}

/**
 * The filter without `field`'s own conditions, as a facet counts (FIL-010): the conditions joined by `and` at the top
 * that test that field alone. An `or` at the top keeps them (leaving one out would narrow it), unless all of it tests
 * that field. A filter left with nothing is none.
 */
export function withoutOwnFilter(filter: GridFilterGroup | null, field: string): GridFilterGroup | null {
  if (filter === null || onlyOn(filter, field)) return null;
  if (filter.combinator === "or") return filter;
  const children = filter.children.filter((child: GridFilterNode): boolean => !onlyOn(child, field));
  return children.length === filter.children.length ? filter : { ...filter, children };
}

/**
 * How often each value of some fields occurs among the rows a match matches (FIL-010, FIL-011). Each field is counted
 * without its own filter, so a multi-select shows what else it could pick: a person who picked "Open" still sees how
 * many are "Closed". A list field counts the rows that hold each value.
 */
export function facetRows<TRow>(rows: readonly TRow[], catalog: GridCatalog<TRow>, request: GridFacetRequest): GridFacets {
  const predicate = translateMatch(request.match, catalog, "body.match");
  const unknown = request.fields.filter((field: string): boolean => !catalog.fields.has(field));
  if (!predicate.ok || unknown.length > 0) {
    const errors = predicate.ok ? {} : predicate.errors;
    throw new GridRefusal(INVALID_QUERY, {
      ...errors,
      ...(unknown.length > 0
        ? { "body.fields": unknown.map((field: string): string => `No column ${field} can be counted`) }
        : {}),
    });
  }
  // The rows each reduced filter matches, worked out once for the fields that share it.
  const matched = new Map<string, readonly TRow[]>();
  /** The rows `field` is counted over. */
  const matchingFor = (field: string): readonly TRow[] => {
    const match: GridMatch = { ...request.match, filter: withoutOwnFilter(request.match.filter, field) };
    const key = JSON.stringify(match.filter);
    const held = matched.get(key);
    if (held !== undefined) return held;
    const reduced = orRefuse(translateMatch(match, catalog, "body.match"));
    const found = rows.filter(matchTest(rows, catalog, compilePredicate(reduced, catalog), match.treeMatch));
    matched.set(key, found);
    return found;
  };

  return {
    facets: request.fields.map((field: string): GridFacet => facetOf(matchingFor(field), specOf(catalog, field))),
  };
}
