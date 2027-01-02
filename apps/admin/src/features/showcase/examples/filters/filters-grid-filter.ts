// The Filters component's query as the grid's server filter (#51): the filter-bar examples (filters 7 and 10) send what
// their chips say to the API, which filters, sorts, pages and counts the rows, so the browser never filters them.
//
// The primitive ships no compiler on purpose: every backend wants a different shape. What it does guarantee is a plain
// serialisable tree, so a compiler is a short recursive walk like this one. It covers the whole operator catalogue,
// and it handles groups as well as rules, so it keeps working when nested groups are turned on.

import type { GridFilterGroup, GridFilterNode } from "@repo/contracts";
import { isFilterRule } from "@repo/ui/components/filters/filters-query";
import {
  isFilterValueList,
  type FilterNode,
  type FilterQuery,
  type FilterRule,
  type FilterValue,
  type FilterValueItem,
} from "@repo/ui/components/filters/filters-types";
import { z } from "zod";

/** The fields of the dataset a filter field reads, by the field's path joined with dots ("account.seats"). */
export type FilterFieldMap = ReadonlyMap<string, readonly string[]>;

/**
 * A node compiled: it matches every row (an unfinished rule, an empty group), it is a server condition, or the grid
 * protocol has no way to say it (a negated "starts with" or "ends with": the API has no opposite of either).
 */
export type CompiledFilter =
  | { readonly kind: "all" }
  | { readonly kind: "node"; readonly node: GridFilterNode }
  | { readonly kind: "unsupported" };

/** The whole query compiled: the filter the API runs (`null` for every row), and how many rules it had to leave out. */
export interface CompiledQuery {
  readonly filter: GridFilterGroup | null;
  readonly leftOut: number;
}

const ScalarSchema = z.union([z.string(), z.number(), z.boolean()]);
const OrderedSchema = z.union([z.number(), z.string()]);
const TextSchema = z.string().min(1);
const SetValuesSchema = z.array(z.union([z.string(), z.number()])).min(1);

const ALL: CompiledFilter = { kind: "all" };
const UNSUPPORTED: CompiledFilter = { kind: "unsupported" };

/**
 * A rule with nothing to test yet, which matches everything: no value, an empty list (unchecking the last option of a
 * many-arity operator commits `[]`), or a range with a bound still unfilled. `empty` and `not_empty` carry no value:
 * for those two, having none is the whole test.
 */
export function isUnfinished(rule: FilterRule): boolean {
  if (rule.operator === "empty" || rule.operator === "not_empty") return false;
  const { value } = rule;
  if (value === undefined) return true;
  if (!isFilterValueList(value)) return value === "";
  return value.length === 0 || value.some((entry: FilterValueItem): boolean => entry === null || entry === "");
}

/** A rule's single value, when it is a text, a number or a yes or no. */
function scalarOf(value: FilterValue | undefined): string | number | boolean | null {
  const scalar = ScalarSchema.safeParse(value);
  return scalar.success ? scalar.data : null;
}

/** The server conditions of one operator on one field, or `null` when the value cannot be sent. */
type FieldTest = (field: string, value: FilterValue | undefined) => GridFilterNode | null;

/** A test that compares one field with the rule's text. */
function textTest(operator: "contains" | "notContains" | "startsWith" | "endsWith"): FieldTest {
  return (field, value) => {
    const text = TextSchema.safeParse(value);
    return text.success ? { kind: "condition", field, operator, value: text.data } : null;
  };
}

/** A test that asks whether a field equals the rule's value, or does not. */
function equalityTest(operator: "eq" | "neq"): FieldTest {
  return (field, value) => {
    const scalar = scalarOf(value);
    return scalar === null ? null : { kind: "condition", field, operator, value: scalar };
  };
}

/** A test that orders a field against the rule's value. */
function orderTest(operator: "lt" | "lte" | "gt" | "gte"): FieldTest {
  return (field, value) => {
    const ordered = OrderedSchema.safeParse(value);
    return ordered.success ? { kind: "condition", field, operator, value: ordered.data } : null;
  };
}

/** A test that asks whether a field is one of the rule's values, or none of them. */
function setTest(operator: "in" | "notIn"): FieldTest {
  return (field, value) => {
    const values = SetValuesSchema.safeParse(value);
    return values.success ? { kind: "condition", field, operator, values: values.data } : null;
  };
}

/** The rule's two range bounds, when both are numbers or both are text. */
function boundsOf(value: FilterValue | undefined): readonly [number | string, number | string] | null {
  const bounds = z.tuple([OrderedSchema, OrderedSchema]).safeParse(value);
  return bounds.success ? bounds.data : null;
}

/** Inside the range, both ends included. */
const betweenTest: FieldTest = (field, value) => {
  const bounds = boundsOf(value);
  if (bounds === null) return null;
  const [from, to] = bounds;
  return { kind: "condition", field, operator: "between", from, to };
};

/** Outside the range: below its start or above its end. */
const outsideTest: FieldTest = (field, value) => {
  const bounds = boundsOf(value);
  if (bounds === null) return null;
  const [from, to] = bounds;
  return {
    kind: "group",
    combinator: "or",
    children: [
      { kind: "condition", field, operator: "lt", value: from },
      { kind: "condition", field, operator: "gt", value: to },
    ],
  };
};

/** A test that asks whether a field holds nothing, or something. */
function emptinessTest(operator: "isEmpty" | "isNotEmpty"): FieldTest {
  return (field) => ({ kind: "condition", field, operator });
}

/**
 * Each operator of the catalogue, as it reads and negated: its test on one field, and how a rule over several fields
 * (the Staff column reads the name and the email) joins them. A test that asks for a match is met by any field (`or`);
 * a test that asks for its absence must hold for every field (`and`), as "not (a or b)" is "not a and not b".
 */
interface OperatorPlan {
  readonly test: FieldTest;
  readonly join: "and" | "or";
}

/** The plan of each operator as written, and `null` for an opposite the API has no way to say. */
const PLANS: ReadonlyMap<string, readonly [plain: OperatorPlan, negated: OperatorPlan | null]> = new Map<
  string,
  readonly [OperatorPlan, OperatorPlan | null]
>([
  [
    "contains",
    [
      { test: textTest("contains"), join: "or" },
      { test: textTest("notContains"), join: "and" },
    ],
  ],
  [
    "not_contains",
    [
      { test: textTest("notContains"), join: "and" },
      { test: textTest("contains"), join: "or" },
    ],
  ],
  ["starts_with", [{ test: textTest("startsWith"), join: "or" }, null]],
  ["ends_with", [{ test: textTest("endsWith"), join: "or" }, null]],
  [
    "is",
    [
      { test: equalityTest("eq"), join: "or" },
      { test: equalityTest("neq"), join: "and" },
    ],
  ],
  [
    "eq",
    [
      { test: equalityTest("eq"), join: "or" },
      { test: equalityTest("neq"), join: "and" },
    ],
  ],
  [
    "is_not",
    [
      { test: equalityTest("neq"), join: "and" },
      { test: equalityTest("eq"), join: "or" },
    ],
  ],
  [
    "neq",
    [
      { test: equalityTest("neq"), join: "and" },
      { test: equalityTest("eq"), join: "or" },
    ],
  ],
  [
    "is_any_of",
    [
      { test: setTest("in"), join: "or" },
      { test: setTest("notIn"), join: "and" },
    ],
  ],
  [
    "is_none_of",
    [
      { test: setTest("notIn"), join: "and" },
      { test: setTest("in"), join: "or" },
    ],
  ],
  [
    "gt",
    [
      { test: orderTest("gt"), join: "or" },
      { test: orderTest("lte"), join: "and" },
    ],
  ],
  [
    "gte",
    [
      { test: orderTest("gte"), join: "or" },
      { test: orderTest("lt"), join: "and" },
    ],
  ],
  [
    "lt",
    [
      { test: orderTest("lt"), join: "or" },
      { test: orderTest("gte"), join: "and" },
    ],
  ],
  [
    "lte",
    [
      { test: orderTest("lte"), join: "or" },
      { test: orderTest("gt"), join: "and" },
    ],
  ],
  [
    "between",
    [
      { test: betweenTest, join: "or" },
      { test: outsideTest, join: "and" },
    ],
  ],
  [
    "not_between",
    [
      { test: outsideTest, join: "and" },
      { test: betweenTest, join: "or" },
    ],
  ],
  [
    "empty",
    [
      { test: emptinessTest("isEmpty"), join: "and" },
      { test: emptinessTest("isNotEmpty"), join: "or" },
    ],
  ],
  [
    "not_empty",
    [
      { test: emptinessTest("isNotEmpty"), join: "or" },
      { test: emptinessTest("isEmpty"), join: "and" },
    ],
  ],
]);

/** Nodes joined under one combinator; a single node stands alone. */
function joined(combinator: "and" | "or", nodes: readonly GridFilterNode[]): GridFilterNode {
  const [only] = nodes;
  return nodes.length === 1 && only !== undefined ? only : { kind: "group", combinator, children: nodes };
}

/** One rule as the API's filter. A field the map does not name, or an operator outside the catalogue, matches all. */
function compileRule(rule: FilterRule, fields: FilterFieldMap): CompiledFilter {
  const plans = PLANS.get(rule.operator);
  const targets = fields.get(rule.path.join(".")) ?? [];
  if (plans === undefined || targets.length === 0 || isUnfinished(rule)) return ALL;
  const [plain, negated] = plans;
  const plan = rule.negated === true ? negated : plain;
  if (plan === null) return UNSUPPORTED;
  const nodes = targets.flatMap((field): readonly GridFilterNode[] => {
    const node = plan.test(field, rule.value);
    return node === null ? [] : [node];
  });
  return nodes.length === 0 ? ALL : { kind: "node", node: joined(plan.join, nodes) };
}

/** How many rules under a node the API cannot run. */
function leftOutUnder(node: FilterNode, fields: FilterFieldMap): number {
  if (isFilterRule(node)) return compileRule(node, fields).kind === "unsupported" ? 1 : 0;
  return node.rules.reduce((sum: number, child: FilterNode): number => sum + leftOutUnder(child, fields), 0);
}

/**
 * A node as the API's filter. A rule the API cannot run is left out of its group, which then asks the rest: the
 * example says so beside the chips, so the table never looks broken. An `and` group keeps its other children; an `or`
 * group with a child that matches everything matches everything.
 */
export function compileFilterNode(node: FilterNode, fields: FilterFieldMap): CompiledFilter {
  if (isFilterRule(node)) return compileRule(node, fields);
  const compiled = node.rules.map((child: FilterNode): CompiledFilter => compileFilterNode(child, fields));
  if (node.combinator === "or" && compiled.some(({ kind }): boolean => kind === "all")) return ALL;
  const nodes = compiled.flatMap((child): readonly GridFilterNode[] => (child.kind === "node" ? [child.node] : []));
  return nodes.length === 0 ? ALL : { kind: "node", node: joined(node.combinator, nodes) };
}

/** The whole query as the filter the API runs, and how many rules it could not send. */
export function compileFilterQuery(query: FilterQuery, fields: FilterFieldMap): CompiledQuery {
  const compiled = compileFilterNode(query, fields);
  const leftOut = leftOutUnder(query, fields);
  if (compiled.kind !== "node") return { filter: null, leftOut };
  const { node } = compiled;
  const filter: GridFilterGroup = node.kind === "group" ? node : { kind: "group", combinator: "and", children: [node] };
  return { filter, leftOut };
}
