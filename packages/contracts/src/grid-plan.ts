// How a server reads a grid query (#51, spec §5.3 FIL-021, ADR draft "the grid's data-source contract"). The API never
// turns a filter into SQL text. It parses the query with `GridQuerySchema`, checks it against the fields the endpoint
// allows (`GridFieldPolicy`, which the endpoint owns and which says nothing about who may see a row: that is the
// endpoint's own authorisation), and gets a `GridQueryPlan`: a typed tree of predicates that its repository maps onto
// its own query builder, one predicate kind at a time.
//
// The client evaluates the same plan over the rows it holds (`@repo/ui-kit-logic`), so the rules below are the one
// definition of what each operator means, on both sides:
//
// - Text is compared folded (`foldGridText`): compatibility-decomposed (NFKD), combining marks removed, lower-cased
//   without a locale. "Émile" matches "emile", and "ﬁle" matches "file". Enum and date values compare exactly.
// - An empty cell is `null`, a missing value, empty text or an empty list. Every operator is false on it, except
//   `isEmpty` and the three negations: `neq`, `notContains` and `notIn` are the exact complements of `eq`, `contains`
//   and `in`, so an empty cell matches them.
// - `between` is inclusive at both ends. An instant is epoch milliseconds; a calendar day of an instant column arrives
//   as `gte` its start and `lt` the next day's start, computed in the viewer's time zone (ADR-0038).
// - A multi-select cell (`multi`) holds a list: `in` means it holds at least one of the values, `notIn` none of them.
// - The search matches a row when each of its terms (`gridSearchTerms`) is contained, folded, in at least one
//   searchable field.

import { z } from "zod";

import type {
  GridFilterCondition,
  GridFilterGroup,
  GridFilterNode,
  GridFilterOperator,
  GridPagination,
  GridQuery,
  GridSort,
} from "./grid.js";

/** What a field holds, which decides the operators it takes and how it sorts. */
export const GridFieldKindSchema = z.enum(["text", "number", "boolean", "instant", "date", "enum", "multi"]);
export type GridFieldKind = z.infer<typeof GridFieldKindSchema>;

/** What an endpoint allows on one of its fields. A field the endpoint does not list cannot be named at all. */
export interface GridFieldPolicy {
  readonly kind: GridFieldKind;
  readonly filterable: boolean;
  readonly sortable: boolean;
  readonly searchable: boolean;
}

/** The fields an endpoint allows, by id. A `Map`, so a field id never reaches an object's prototype. */
export type GridFieldPolicies = ReadonlyMap<string, GridFieldPolicy>;

const EMPTINESS: readonly GridFilterOperator[] = ["isEmpty", "isNotEmpty"];
const EQUALITY: readonly GridFilterOperator[] = ["eq", "neq"];
const ORDER: readonly GridFilterOperator[] = ["lt", "lte", "gt", "gte", "between"];
const SETS: readonly GridFilterOperator[] = ["in", "notIn"];
const TEXT: readonly GridFilterOperator[] = ["contains", "notContains", "startsWith", "endsWith"];

/** The operators each kind of field takes. Anything else is a type mismatch. */
export const GRID_OPERATORS_BY_KIND: Readonly<Record<GridFieldKind, readonly GridFilterOperator[]>> = {
  text: [...EQUALITY, ...TEXT, ...SETS, ...EMPTINESS],
  number: [...EQUALITY, ...ORDER, ...SETS, ...EMPTINESS],
  boolean: [...EQUALITY, ...EMPTINESS],
  instant: [...EQUALITY, ...ORDER, ...EMPTINESS],
  date: [...EQUALITY, ...ORDER, ...SETS, ...EMPTINESS],
  enum: [...EQUALITY, ...SETS, ...EMPTINESS],
  multi: [...SETS, ...EMPTINESS],
};

/** Every operator a condition may have, in the contract's order. */
export const GRID_FILTER_OPERATORS: readonly GridFilterOperator[] = [...EQUALITY, ...ORDER, ...TEXT, ...SETS, ...EMPTINESS];

const FiniteSchema = z.number().finite();
type Operand = string | number | boolean;

/** The operand each kind of field compares with. A date is `YYYY-MM-DD` text; an instant is epoch milliseconds. */
const OPERAND_SCHEMAS: Readonly<Record<GridFieldKind, z.ZodType<Operand>>> = {
  text: z.string(),
  number: FiniteSchema,
  boolean: z.boolean(),
  instant: FiniteSchema,
  date: z.iso.date(),
  enum: z.union([z.string(), FiniteSchema]),
  multi: z.union([z.string(), FiniteSchema]),
};

/** Whether `kind` takes `operator`. */
export function isGridOperatorAllowed(kind: GridFieldKind, operator: GridFilterOperator): boolean {
  return GRID_OPERATORS_BY_KIND[kind].includes(operator);
}

/** The values a condition compares the cell with, in order. */
export function gridConditionOperands(condition: GridFilterCondition): readonly Operand[] {
  switch (condition.operator) {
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
      return [condition.value];
    case "in":
    case "notIn":
      return condition.values;
    case "between":
      return [condition.from, condition.to];
    case "isEmpty":
    case "isNotEmpty":
      return [];
  }
}

/** Whether a condition suits a field of `kind`: the operator is one the kind takes, and every operand is of its type. */
export function gridConditionFits(kind: GridFieldKind, condition: GridFilterCondition): boolean {
  const schema = OPERAND_SCHEMAS[kind];
  return (
    isGridOperatorAllowed(kind, condition.operator) &&
    gridConditionOperands(condition).every((operand: Operand): boolean => schema.safeParse(operand).success)
  );
}

/** Text as both sides compare it: compatibility-decomposed, without combining marks, lower-cased without a locale. */
export function foldGridText(text: string): string {
  return text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
}

/** The words of a search, folded, each once, in the order typed. */
export function gridSearchTerms(search: string): readonly string[] {
  return [...new Set(foldGridText(search).split(/\s+/u))].filter((term: string): boolean => term !== "");
}

/** A test of one field. Text operands are already folded, and a list of values holds each value once. */
export interface GridConditionPredicate {
  readonly kind: "condition";
  readonly fieldKind: GridFieldKind;
  readonly condition: GridFilterCondition;
}

/** The global search: each term must be in at least one of `fields`. */
export interface GridSearchPredicate {
  readonly kind: "search";
  readonly terms: readonly string[];
  readonly fields: readonly string[];
}

/** Every child holds (`all`), or at least one does (`any`). A group always has a child. */
export interface GridGroupPredicate {
  readonly kind: "all" | "any";
  readonly children: readonly GridPredicate[];
}

/** One node of the plan's `where`. */
export type GridPredicate = GridConditionPredicate | GridSearchPredicate | GridGroupPredicate;

/** One column of the order, with the kind that says how it compares. Empty values go where `nulls` says. */
export interface GridPlanOrder extends GridSort {
  readonly fieldKind: GridFieldKind;
}

/** Which rows to return: `offset` rows skipped, or the rows after a cursor the server gave out. */
export type GridPlanPage =
  | { readonly kind: "offset"; readonly offset: number; readonly limit: number }
  | { readonly kind: "cursor"; readonly cursor: string | null; readonly limit: number };

/** A checked query, ready for a repository to translate. `where` is `null` when every row matches. */
export interface GridQueryPlan {
  readonly where: GridPredicate | null;
  readonly orderBy: readonly GridPlanOrder[];
  readonly page: GridPlanPage;
  readonly grouping: readonly string[];
}

/** One reason a server refuses a query: where (a dotted path) and why. */
export interface GridPlanIssue {
  readonly path: string;
  readonly message: string;
}

/** A plan, or every reason the query was refused. */
export type GridPlanResult =
  | { readonly ok: true; readonly plan: GridQueryPlan }
  | { readonly ok: false; readonly issues: readonly GridPlanIssue[] };

/** An operand as it is compared: text folded for a text field, anything else as it is. */
function foldOperand(kind: GridFieldKind, operand: Operand): Operand {
  const text = z.string().safeParse(operand);
  return kind === "text" && text.success ? foldGridText(text.data) : operand;
}

/** A condition with its operands as they are compared: text folded, and each listed value once. */
export function compareFormOfGridCondition(kind: GridFieldKind, condition: GridFilterCondition): GridFilterCondition {
  switch (condition.operator) {
    case "eq":
    case "neq":
      return { ...condition, value: foldOperand(kind, condition.value) };
    case "contains":
    case "notContains":
    case "startsWith":
    case "endsWith":
      return { ...condition, value: kind === "text" ? foldGridText(condition.value) : condition.value };
    case "in":
    case "notIn": {
      const values = condition.values.map((value: string | number): string | number => {
        const text = z.string().safeParse(value);
        return kind === "text" && text.success ? foldGridText(text.data) : value;
      });
      return { ...condition, values: [...new Set(values)] };
    }
    case "lt":
    case "lte":
    case "gt":
    case "gte":
    case "between":
    case "isEmpty":
    case "isNotEmpty":
      return condition;
  }
}

/** Collects the issues of one plan as it is built. */
class PlanIssues {
  public readonly list: GridPlanIssue[] = [];

  /** Records that `path` is refused, and why. */
  public add(path: string, message: string): void {
    this.list.push({ path, message });
  }
}

/** The policy of a field the query names, or `null` after recording why it is refused. */
function policyFor(
  policies: GridFieldPolicies,
  field: string,
  path: string,
  issues: PlanIssues,
  capability: "filterable" | "sortable",
): GridFieldPolicy | null {
  const policy = policies.get(field);
  if (policy === undefined) {
    issues.add(path, `Unknown field "${field}"`);
    return null;
  }
  if (!policy[capability]) {
    issues.add(path, `The field "${field}" is not ${capability}`);
    return null;
  }
  return policy;
}

/** The predicate of one filter node, or `null` for a group with nothing in it. */
function planNode(node: GridFilterNode, path: string, policies: GridFieldPolicies, issues: PlanIssues): GridPredicate | null {
  if (node.kind === "group") return planGroup(node, path, policies, issues);
  const policy = policyFor(policies, node.field, `${path}.field`, issues, "filterable");
  if (policy === null) return null;
  if (!gridConditionFits(policy.kind, node)) {
    issues.add(path, `The ${policy.kind} field "${node.field}" cannot take "${node.operator}" with these values`);
    return null;
  }
  return { kind: "condition", fieldKind: policy.kind, condition: compareFormOfGridCondition(policy.kind, node) };
}

/** The predicate of a group: its children joined, or `null` when none is left. */
function planGroup(group: GridFilterGroup, path: string, policies: GridFieldPolicies, issues: PlanIssues): GridPredicate | null {
  const children = group.children
    .map((child: GridFilterNode, index: number): GridPredicate | null =>
      planNode(child, `${path}.children.${index}`, policies, issues),
    )
    .filter((child: GridPredicate | null): child is GridPredicate => child !== null);
  if (children.length === 0) return null;
  return { kind: group.combinator === "and" ? "all" : "any", children };
}

/** The search predicate, or `null` when the search has no terms. */
function planSearch(search: string, policies: GridFieldPolicies): GridPredicate | null {
  const terms = gridSearchTerms(search);
  if (terms.length === 0) return null;
  const fields = [...policies].filter(([, policy]): boolean => policy.searchable).map(([field]): string => field);
  return { kind: "search", terms, fields };
}

/** The rows a pagination asks for. */
function planPage(pagination: GridPagination): GridPlanPage {
  return pagination.kind === "offset"
    ? { kind: "offset", offset: pagination.pageIndex * pagination.pageSize, limit: pagination.pageSize }
    : { kind: "cursor", cursor: pagination.cursor, limit: pagination.pageSize };
}

/**
 * Checks a parsed query against the fields an endpoint allows, and plans it. It refuses, with every issue, a field the
 * endpoint does not list or does not allow for that use, an operator the field's kind does not take, and an operand
 * of the wrong type. The client drops such parts with a warning before it sends a query, so a server only refuses a
 * query that no grid of ours wrote.
 */
export function planGridQuery(query: GridQuery, policies: GridFieldPolicies): GridPlanResult {
  const issues = new PlanIssues();
  const filter = query.filter === null ? null : planGroup(query.filter, "filter", policies, issues);
  const search = planSearch(query.search, policies);
  const orderBy = query.sorting
    .map((sort: GridSort, index: number): GridPlanOrder | null => {
      const policy = policyFor(policies, sort.field, `sorting.${index}.field`, issues, "sortable");
      return policy === null ? null : { ...sort, fieldKind: policy.kind };
    })
    .filter((order: GridPlanOrder | null): order is GridPlanOrder => order !== null);
  query.grouping.forEach((field: string, index: number): void => {
    if (!policies.has(field)) issues.add(`grouping.${index}`, `Unknown field "${field}"`);
  });
  if (issues.list.length > 0) return { ok: false, issues: issues.list };

  const parts = [search, filter].filter((part: GridPredicate | null): part is GridPredicate => part !== null);
  const where: GridPredicate | null = parts.length > 1 ? { kind: "all", children: parts } : (parts.at(0) ?? null);
  return { ok: true, plan: { where, orderBy, page: planPage(query.pagination), grouping: query.grouping } };
}
