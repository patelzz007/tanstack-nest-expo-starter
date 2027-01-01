// A grid query in the address bar (#51, FIL-017; ADR-0014 "URL state with the router", answer 14). The encoding is
// compact, readable and versioned. Only the parts that differ from the grid's defaults are written, so the plain page
// keeps a plain address:
//
// | Parameter | Holds                                     | Example                                  |
// | --------- | ----------------------------------------- | ---------------------------------------- |
// | `v`       | The format's version, with any other part | `1`                                      |
// | `sort`    | `field:direction:nulls`, comma-separated  | `revenue:desc:last,title:asc:first`      |
// | `q`       | The global search                         | `milk`                                   |
// | `f`       | The filter as JSON tuples (below)         | `["&",["status","eq","ACTIVE"]]`         |
// | `page`    | The page number, counted from 1           | `3`                                      |
// | `size`    | The page size                             | `50`                                     |
// | `cursor`  | The cursor of a grid that pages by cursor | `eyJpZCI6…`                              |
// | `group`   | The grouping fields, comma-separated      | `status,region`                          |
//
// A filter group is `["&", child, …]` (and) or `["|", child, …]` (or); a condition is `[field, operator, operands…]`:
// `["revenue","between",1,10]`, `["status","in","A","B"]`, `["title","isEmpty"]`. A field starts with a letter or `_`,
// so it is never `&` or `|`. Every name can carry a prefix, so two grids can share one address.
//
// Reading goes through `normalizeGridQuery`: whatever cannot be used is dropped with a warning and the grid's default
// takes its place, so a mistyped or outdated address still opens the page. A version this code does not know is
// ignored as a whole, with one warning.

import { GRID_FILTER_MAX_DEPTH, type GridFilterNode, type GridPagination, type GridQuery } from "@repo/contracts";
import { z } from "zod";

import type { GridFieldCatalog } from "../filtering/grid-field";
import type { GridWarnings } from "../ports/grid-ports";
import type { GridUrlParams } from "../ports/grid-read-ports";
import { gridWarning } from "../types/grid-warning";
import { normalizeGridQuery } from "./grid-query-normalize";

/** The version this code writes and reads. */
export const GRID_URL_VERSION = "1";

/**
 * The most characters one parameter may hold; a longer one is ignored, with a warning, before it is read. The query's
 * own limits (conditions, set values, sorts) fit well inside it; it only keeps a hostile link from making the page
 * parse megabytes of JSON.
 */
export const GRID_URL_MAX_PARAM_LENGTH = 32_768;

const NAMES = ["v", "sort", "q", "f", "page", "size", "cursor", "group"];
const AND = "&";
const OR = "|";

/** Every value JSON can hold; an array is an object too. */
type JsonItem = string | number | boolean | null | object;
/** One level of an array, read without reading what its items hold. */
const ShallowArraySchema = z.array(z.custom<JsonItem>((value): boolean => value !== undefined));
const TextSchema = z.string();

/** The names of a grid's parameters with `prefix`, in the order the table above lists them. */
export function gridUrlParamNames(prefix = ""): readonly string[] {
  return NAMES.map((name: string): string => `${prefix}${name}`);
}

/** One node as a tuple. */
function nodeTuple(node: GridFilterNode): JsonItem[] {
  if (node.kind === "group") return [node.combinator === "and" ? AND : OR, ...node.children.map(nodeTuple)];
  switch (node.operator) {
    case "in":
    case "notIn":
      return [node.field, node.operator, ...node.values];
    case "between":
      return [node.field, node.operator, node.from, node.to];
    case "isEmpty":
    case "isNotEmpty":
      return [node.field, node.operator];
    case "eq":
    case "neq":
    case "lt":
    case "lte":
    case "gt":
    case "gte":
    case "contains":
    case "notContains":
    case "startsWith":
    case "endsWith":
      return [node.field, node.operator, node.value];
  }
}

/** The text of each part, or `null` when the part is the default and goes unwritten. */
function partTexts(query: GridQuery): ReadonlyMap<string, string | null> {
  const { sorting, filter, search, pagination, grouping } = query;
  return new Map<string, string | null>([
    [
      "sort",
      sorting.length === 0
        ? null
        : sorting.map(({ field, direction, nulls }): string => `${field}:${direction}:${nulls}`).join(","),
    ],
    ["q", search === "" ? null : search],
    ["f", filter === null ? null : JSON.stringify(nodeTuple(filter))],
    ["page", pagination.kind === "offset" ? String(pagination.pageIndex + 1) : null],
    ["size", String(pagination.pageSize)],
    ["cursor", pagination.kind === "cursor" ? pagination.cursor : null],
    ["group", grouping.length === 0 ? null : grouping.join(",")],
  ]);
}

/**
 * The parameters of `query`: each part that differs from `defaults`, and the version when there is any. A part equal to
 * its default is left out, so the default query has no parameters at all.
 */
export function encodeGridQueryParams(query: GridQuery, defaults: GridQuery, prefix = ""): Map<string, string> {
  const own = partTexts(query);
  const base = partTexts(defaults);
  const params = new Map<string, string>();
  for (const [name, text] of own) {
    if (text !== null && text !== base.get(name)) params.set(`${prefix}${name}`, text);
  }
  if (params.size > 0) params.set(`${prefix}v`, GRID_URL_VERSION);
  return params;
}

/** A node from its tuple, as far as the tuple says; the normaliser checks the rest. Deeper than the bound, unread. */
function tupleNode(item: JsonItem, level: number): object {
  const tuple = ShallowArraySchema.safeParse(item);
  if (!tuple.success) return { kind: "invalid" };
  const [head, ...rest] = tuple.data;
  if (head === AND || head === OR) {
    const combinator = head === AND ? "and" : "or";
    const children = level > GRID_FILTER_MAX_DEPTH ? [] : rest.map((child: JsonItem): object => tupleNode(child, level + 1));
    return { kind: "group", combinator, children };
  }
  const field = TextSchema.safeParse(head);
  const operator = TextSchema.safeParse(rest.at(0));
  if (!field.success || !operator.success) return { kind: "invalid" };
  const operands = rest.slice(1);
  const base = { kind: "condition", field: field.data, operator: operator.data };
  switch (operator.data) {
    case "in":
    case "notIn":
      return { ...base, values: operands };
    case "between":
      return { ...base, from: operands.at(0), to: operands.at(1) };
    case "isEmpty":
    case "isNotEmpty":
      return base;
    default:
      return { ...base, value: operands.at(0) };
  }
}

/** The filter of the `f` parameter, as an object for the normaliser, or a warning and `undefined` (the default). */
function readFilter(text: string, warnings: GridWarnings): object | null | undefined {
  try {
    return tupleNode(z.custom<JsonItem>().parse(JSON.parse(text)), 1);
  } catch {
    warnings.warn(gridWarning("query-invalid", "f", "The filter in the address is not JSON; the default is used"));
    return undefined;
  }
}

/** The sorts of the `sort` parameter. A sort without a null order puts empty cells last. */
function readSorting(text: string): object[] {
  return text.split(",").map((entry: string): object => {
    const [field, direction, nulls = "last"] = entry.split(":");
    return { field, direction, nulls };
  });
}

/** The pagination the parameters describe, in the kind of the defaults; missing numbers take the defaults'. */
function readPagination(text: (name: string) => string | undefined, fallback: GridPagination): object | undefined {
  const page = text("page");
  const size = text("size");
  const cursor = text("cursor");
  if (page === undefined && size === undefined && cursor === undefined) return undefined;
  const pageSize = size === undefined ? fallback.pageSize : Number(size);
  if (fallback.kind === "cursor") return { kind: "cursor", cursor: cursor ?? null, pageSize };
  return { kind: "offset", pageIndex: page === undefined ? fallback.pageIndex : Number(page) - 1, pageSize };
}

/**
 * The query the parameters describe, as this grid can run it. Parts that are missing take `defaults`; anything that
 * cannot be used is dropped with a warning (see `normalizeGridQuery`). A version this code does not know gives
 * `defaults`, with a warning.
 */
export function decodeGridQueryParams<TRow>(
  params: GridUrlParams,
  catalog: GridFieldCatalog<TRow>,
  defaults: GridQuery,
  warnings: GridWarnings,
  prefix = "",
): GridQuery {
  const version = params.get(`${prefix}v`);
  if (version !== undefined && version !== GRID_URL_VERSION) {
    warnings.warn(
      gridWarning("query-invalid", `${prefix}v`, `Version ${version} of the address is unknown; the defaults are used`),
    );
    return defaults;
  }
  const text = (name: string): string | undefined => {
    const value = params.get(`${prefix}${name}`);
    if (value === undefined || value.length <= GRID_URL_MAX_PARAM_LENGTH) return value;
    warnings.warn(
      gridWarning(
        "query-limit-exceeded",
        `${prefix}${name}`,
        `A parameter of the address holds at most ${GRID_URL_MAX_PARAM_LENGTH} characters; it is ignored`,
      ),
    );
    return undefined;
  };
  const sort = text("sort");
  const filter = text("f");
  const group = text("group");
  const parts: {
    sorting?: object[];
    filter?: object | null;
    search?: string;
    pagination?: object;
    grouping?: string[];
  } = {};
  if (sort !== undefined) parts.sorting = sort === "" ? [] : readSorting(sort);
  if (filter !== undefined) {
    const read = readFilter(filter, warnings);
    if (read !== undefined) parts.filter = read;
  }
  const search = text("q");
  if (search !== undefined) parts.search = search;
  const pagination = readPagination(text, defaults.pagination);
  if (pagination !== undefined) parts.pagination = pagination;
  if (group !== undefined) parts.grouping = group === "" ? [] : group.split(",");
  return normalizeGridQuery(parts, catalog, defaults, warnings);
}
