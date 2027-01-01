// Translates a grid's filter and search into the server's own predicate (spec §5.3, FIL-021, FIL-022). Only fields
// and operators of the catalog pass, and each value must be of its field's kind; anything else is reported by the
// field of the request it came from. The result is plain data that names fields of the catalog only, never text to
// run: the in-memory adapter evaluates it, and `toPrismaWhere` turns it into a Prisma `where` object for a database.
import type { FieldErrors, GridFilterCondition, GridFilterNode, GridMatch } from "@repo/contracts";
import { z } from "zod";

import type { GridCatalog, GridFieldKind, GridFieldSpec } from "./grid-catalog.js";

/** A value a predicate compares a field with. */
export type GridValue = string | number | boolean;

/** How a field is compared with a value. */
export type GridCompareOp = "equals" | "lt" | "lte" | "gt" | "gte";

/** How a text field is matched, without regard to capitals. */
export type GridTextOp = "contains" | "startsWith" | "endsWith";

/**
 * A test of a stored row. A comparison with an empty value is false, as in SQL, so a negation of a nullable field
 * says what it does about empty values itself: `neq`, `notIn` and `notContains` also match them.
 */
export type GridPredicate =
  | { readonly kind: "all" }
  | { readonly kind: "and"; readonly children: readonly GridPredicate[] }
  | { readonly kind: "or"; readonly children: readonly GridPredicate[] }
  | { readonly kind: "not"; readonly child: GridPredicate }
  | { readonly kind: "compare"; readonly field: string; readonly op: GridCompareOp; readonly value: GridValue }
  | { readonly kind: "in"; readonly field: string; readonly values: readonly (string | number)[] }
  | { readonly kind: "text"; readonly field: string; readonly op: GridTextOp; readonly value: string }
  | { readonly kind: "null"; readonly field: string };

/** A translation, or what was wrong with the request, by the field of the request. */
export type GridTranslation<TValue> =
  | { readonly ok: true; readonly value: TValue }
  | { readonly ok: false; readonly errors: FieldErrors };

const TextValueSchema = z.string();
const NumberValueSchema = z.number();
const BooleanValueSchema = z.boolean();
const DateValueSchema = z.iso.date();

/** Collects the problems of one request, by the path of the field they are about. */
export class GridIssues {
  private readonly messages = new Map<string, string[]>();

  /** Notes a problem with one field of the request. */
  public add(path: string, message: string): void {
    this.messages.set(path, [...(this.messages.get(path) ?? []), message]);
  }

  /** Whether nothing was wrong. */
  public get isEmpty(): boolean {
    return this.messages.size === 0;
  }

  /** The problems, as an API error's field errors. */
  public toFieldErrors(): FieldErrors {
    return Object.fromEntries(this.messages);
  }

  /** The value when nothing was wrong, or else the problems. */
  public result<TValue>(value: TValue): GridTranslation<TValue> {
    return this.isEmpty ? { ok: true, value } : { ok: false, errors: this.toFieldErrors() };
  }
}

/** Every row. */
export const MATCH_ALL: GridPredicate = { kind: "all" };

/** All of the tests; `all` ones add nothing. */
export function allOf(children: readonly GridPredicate[]): GridPredicate {
  const tests = children.filter((child: GridPredicate): boolean => child.kind !== "all");
  const only = tests.at(0);
  if (only !== undefined && tests.length === 1) return only;

  return tests.length === 0 ? MATCH_ALL : { kind: "and", children: tests };
}

/** The text values a field of this kind takes, or `undefined` for a value of another kind. */
function valueFor(kind: GridFieldKind, value: GridValue): GridValue | undefined {
  const schema = {
    text: TextValueSchema,
    number: NumberValueSchema,
    instant: NumberValueSchema,
    boolean: BooleanValueSchema,
    date: DateValueSchema,
    multi: TextValueSchema,
  }[kind];
  const parsed = schema.safeParse(value);

  return parsed.success ? parsed.data : undefined;
}

/** A negation that also matches empty values of a nullable field, as a person expects "is not" to. */
function negate<TRow>(spec: GridFieldSpec<TRow>, test: GridPredicate): GridPredicate {
  const negation: GridPredicate = { kind: "not", child: test };
  return spec.nullable ? { kind: "or", children: [negation, { kind: "null", field: spec.name }] } : negation;
}

/**
 * The test for an empty value: a missing value, empty text, or a multi field's empty list (which any multi field may
 * hold). Undefined for a field that is never empty.
 */
function emptiness<TRow>(spec: GridFieldSpec<TRow>): GridPredicate | undefined {
  if (spec.kind === "multi") return { kind: "null", field: spec.name };
  const blank: GridPredicate = { kind: "compare", field: spec.name, op: "equals", value: "" };
  const missing: GridPredicate = { kind: "null", field: spec.name };
  if (spec.kind === "text") return spec.nullable ? { kind: "or", children: [missing, blank] } : blank;

  return spec.nullable ? missing : undefined;
}

const ORDERED_KINDS: ReadonlySet<GridFieldKind> = new Set<GridFieldKind>(["number", "instant", "date"]);

/** The operators of a multi field: whether its list holds one of some values, and whether it is empty. */
const MULTI_OPERATORS: ReadonlySet<GridFilterCondition["operator"]> = new Set<GridFilterCondition["operator"]>([
  "in",
  "notIn",
  "isEmpty",
  "isNotEmpty",
]);

/** Translates one condition on a field of the catalog, or notes why it cannot be. */
function translateCondition<TRow>(
  condition: GridFilterCondition,
  spec: GridFieldSpec<TRow>,
  path: string,
  issues: GridIssues,
): GridPredicate {
  const refuse = (): GridPredicate => {
    issues.add(`${path}.operator`, `The column ${spec.name} does not take ${condition.operator}`);
    return MATCH_ALL;
  };
  /** The value, checked against the field's kind. */
  const checked = (value: GridValue, at: string): GridValue => {
    const known = valueFor(spec.kind, value);
    if (known === undefined) issues.add(`${path}.${at}`, `The column ${spec.name} holds ${spec.kind} values`);
    return known ?? value;
  };
  const field = spec.name;

  // A multi field takes only the set operators and emptiness (`GRID_OPERATORS_BY_KIND`): `in` means it holds one of them.
  if (spec.kind === "multi" && !MULTI_OPERATORS.has(condition.operator)) return refuse();
  switch (condition.operator) {
    case "eq":
      return { kind: "compare", field, op: "equals", value: checked(condition.value, "value") };
    case "neq":
      return negate(spec, { kind: "compare", field, op: "equals", value: checked(condition.value, "value") });
    case "lt":
    case "lte":
    case "gt":
    case "gte":
      if (!ORDERED_KINDS.has(spec.kind)) return refuse();
      return { kind: "compare", field, op: condition.operator, value: checked(condition.value, "value") };
    case "between": {
      if (!ORDERED_KINDS.has(spec.kind)) return refuse();
      const low: GridPredicate = { kind: "compare", field, op: "gte", value: checked(condition.from, "from") };
      return { kind: "and", children: [low, { kind: "compare", field, op: "lte", value: checked(condition.to, "to") }] };
    }
    case "contains":
    case "startsWith":
    case "endsWith":
      if (spec.kind !== "text") return refuse();
      return { kind: "text", field, op: condition.operator, value: condition.value };
    case "notContains":
      if (spec.kind !== "text") return refuse();
      return negate(spec, { kind: "text", field, op: "contains", value: condition.value });
    case "in":
    case "notIn": {
      if (spec.kind === "boolean") return refuse();
      condition.values.forEach((value: string | number, index: number): void => {
        checked(value, `values.${index}`);
      });
      const test: GridPredicate = { kind: "in", field, values: condition.values };
      return condition.operator === "in" ? test : negate(spec, test);
    }
    case "isEmpty":
    case "isNotEmpty": {
      const test = emptiness(spec);
      if (test === undefined) return refuse();
      return condition.operator === "isEmpty" ? test : { kind: "not", child: test };
    }
  }
}

/** Translates a node of the filter tree. */
function translateNode<TRow>(node: GridFilterNode, catalog: GridCatalog<TRow>, path: string, issues: GridIssues): GridPredicate {
  if (node.kind === "condition") {
    const spec = catalog.fields.get(node.field);
    if (spec === undefined) {
      issues.add(`${path}.field`, `No column ${node.field} can be filtered`);
      return MATCH_ALL;
    }
    return translateCondition(node, spec, path, issues);
  }

  const children = node.children.map((child: GridFilterNode, index: number): GridPredicate =>
    translateNode(child, catalog, `${path}.children.${index}`, issues),
  );
  return { kind: node.combinator, children };
}

/** The global search: any search field contains the text. Spaces around it do not count; empty text matches all. */
function translateSearch<TRow>(search: string, catalog: GridCatalog<TRow>, path: string, issues: GridIssues): GridPredicate {
  const text = search.trim();
  if (text === "") return MATCH_ALL;
  if (catalog.searchFields.length === 0) {
    issues.add(path, "This grid has no search");
    return MATCH_ALL;
  }

  return {
    kind: "or",
    children: catalog.searchFields.map((spec: GridFieldSpec<TRow>): GridPredicate => ({
      kind: "text",
      field: spec.name,
      op: "contains",
      value: text,
    })),
  };
}

/**
 * The predicate of the rows a filter and a search match, or the problems with them. `path` is where the match sits in
 * the request, such as `body` or `body.selection.match`, so that each problem names its own field.
 */
export function translateMatch<TRow>(match: GridMatch, catalog: GridCatalog<TRow>, path: string): GridTranslation<GridPredicate> {
  const issues = new GridIssues();
  const filter = match.filter === null ? MATCH_ALL : translateNode(match.filter, catalog, `${path}.filter`, issues);
  const search = translateSearch(match.search, catalog, `${path}.search`, issues);

  return issues.result(allOf([filter, search]));
}
