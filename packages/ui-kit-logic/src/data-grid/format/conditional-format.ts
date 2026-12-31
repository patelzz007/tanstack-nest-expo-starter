/**
 * Applying conditional formatting rules: compile a rule list once (validate, order, index), then resolve the style of
 * any cell or row from it. Pure: the rules and the records are only read, never changed.
 *
 * **Priority and conflicts.** Rules are put in one total order, whatever order they were given in: priority (lower
 * first), then `cell` scope before `row`, then id. A cell takes each facet of its style (tone, surface, weight) from
 * the first matching rule that sets it, so a higher-priority rule wins a conflict and rules that set different facets
 * combine. A matching rule with `stopIfTrue` ends the walk for that cell.
 *
 * **Errors.** A duplicate rule id throws, because it would make the order and any saved reference ambiguous. Anything
 * else (an invalid rule, an unknown column or predicate) is a warning, and the rule is left out (Phase 0 answer 7).
 */
import { z } from "zod";

import {
  ConditionalRuleSchema,
  type ComparisonOperator,
  type Condition,
  type ConditionalRule,
  type ConditionalRuleInput,
  type RuleScope,
  type TextWeight,
  type ToneSurface,
} from "./conditional-rule";
import type { CellScalar, CellTone } from "./format-result";

/** What a condition can read: the row, its id, and any column's value by id. */
export interface ConditionContext<TRow> {
  readonly row: TRow;
  readonly rowId: string;
  readonly getValue: (columnId: string) => CellScalar;
}

/** The outcome of a formula condition: true or false, or a failure (the rule then does not match). */
export type FormulaConditionResult = { readonly ok: true; readonly value: boolean } | { readonly ok: false };

/** The formula engine, as conditional formatting sees it. The formula track fills it. */
export interface FormulaConditionPort<TRow> {
  readonly evaluate: (expression: string, context: ConditionContext<TRow>) => FormulaConditionResult;
}

/** A typed predicate the consumer registers by id. */
export type RowPredicate<TRow> = (context: ConditionContext<TRow>) => boolean;

/** What resolving a style may call out to. */
export interface ConditionalFormattingPorts<TRow> {
  readonly formula?: FormulaConditionPort<TRow> | undefined;
  readonly predicates?: ReadonlyMap<string, RowPredicate<TRow>> | undefined;
}

/** Why a rule was left out. */
export type ConditionalWarningCode =
  | "invalid-rule"
  | "unknown-column"
  | "unknown-reference-column"
  | "unknown-predicate"
  | "too-many-rules";

/** One rule left out, and why. */
export interface ConditionalWarning {
  readonly code: ConditionalWarningCode;
  /** The rule's id, when it had a readable one. */
  readonly ruleId: string | null;
  readonly message: string;
}

/** Two rules share an id. */
export class DuplicateConditionalRuleIdError extends Error {
  public readonly ruleId: string;

  /** Names the id that appears twice. */
  public constructor(ruleId: string) {
    super(`Two conditional formatting rules share the id "${ruleId}"`);
    this.name = "DuplicateConditionalRuleIdError";
    this.ruleId = ruleId;
  }
}

/** A validated, ordered rule list, indexed by column. Build one with {@link compileConditionalRules}. */
export interface CompiledConditionalRules {
  /** Every kept rule, in the order they are applied. */
  readonly rules: readonly ConditionalRule[];
  /** The row-scope rules, in order. */
  readonly rowRules: readonly ConditionalRule[];
  /** For each column with cell rules: its cell rules and the row rules, merged in order. */
  readonly cellRulesByColumn: ReadonlyMap<string, readonly ConditionalRule[]>;
}

/** What {@link compileConditionalRules} checks rules against. */
export interface ConditionalRuleCatalogue {
  readonly columnIds: ReadonlySet<string>;
  /** The predicate ids the consumer registers; omitted, predicate rules are not checked. */
  readonly predicateIds?: ReadonlySet<string> | undefined;
}

/** The compiled rules and the warnings about rules left out. */
export interface ConditionalCompilation {
  readonly compiled: CompiledConditionalRules;
  readonly warnings: readonly ConditionalWarning[];
}

/** The style a cell or row resolves to, and the rules that gave it (for a tooltip or a test). */
export interface ResolvedCellStyle {
  readonly tone: CellTone | null;
  readonly surface: ToneSurface | null;
  readonly weight: TextWeight | null;
  readonly ruleIds: readonly string[];
}

/** No rule matched. */
export const NO_CONDITIONAL_STYLE: ResolvedCellStyle = { tone: null, surface: null, weight: null, ruleIds: [] };

/** A rule id read from input that may not parse, for a warning. */
const LooseIdSchema = z.object({ id: z.string() });

/** The most rules one grid keeps; the rest are left out with a warning, a bound on the work per cell. */
export const MAX_CONDITIONAL_RULES = 500;

/** Percent units per whole. */
const PERCENT_UNITS = 100;

/** The order of scopes at equal priority. */
const SCOPE_ORDER: Readonly<Record<RuleScope, number>> = { cell: 0, row: 1 };

/** Compares two rules in application order. Ids are unique, so the order is total. */
function compareRules(left: ConditionalRule, right: ConditionalRule): number {
  if (left.priority !== right.priority) {
    return left.priority - right.priority;
  }
  if (left.scope !== right.scope) {
    return SCOPE_ORDER[left.scope] - SCOPE_ORDER[right.scope];
  }
  return left.id < right.id ? -1 : 1;
}

/** The warning for a rule that names something unknown, or `null` when it is consistent with the catalogue. */
function catalogueWarning(rule: ConditionalRule, catalogue: ConditionalRuleCatalogue): ConditionalWarning | null {
  if (!catalogue.columnIds.has(rule.columnId)) {
    return { code: "unknown-column", ruleId: rule.id, message: `Rule "${rule.id}" reads unknown column "${rule.columnId}"` };
  }
  const { condition } = rule;
  if (condition.kind === "percentage" && condition.of.kind === "column" && !catalogue.columnIds.has(condition.of.columnId)) {
    return {
      code: "unknown-reference-column",
      ruleId: rule.id,
      message: `Rule "${rule.id}" divides by unknown column "${condition.of.columnId}"`,
    };
  }
  if (
    condition.kind === "predicate" &&
    catalogue.predicateIds !== undefined &&
    !catalogue.predicateIds.has(condition.predicateId)
  ) {
    return {
      code: "unknown-predicate",
      ruleId: rule.id,
      message: `Rule "${rule.id}" names unknown predicate "${condition.predicateId}"`,
    };
  }
  return null;
}

/**
 * Validates and orders `inputs`. Throws {@link DuplicateConditionalRuleIdError} when two rules share an id; every other
 * problem leaves that rule out with a warning.
 */
export function compileConditionalRules(
  inputs: readonly ConditionalRuleInput[],
  catalogue: ConditionalRuleCatalogue,
): ConditionalCompilation {
  const seen = new Set<string>();
  const kept: ConditionalRule[] = [];
  const warnings: ConditionalWarning[] = [];
  for (const input of inputs) {
    const looseId = LooseIdSchema.safeParse(input);
    if (looseId.success) {
      if (seen.has(looseId.data.id)) {
        throw new DuplicateConditionalRuleIdError(looseId.data.id);
      }
      seen.add(looseId.data.id);
    }
    const parsed = ConditionalRuleSchema.safeParse(input);
    if (!parsed.success) {
      warnings.push({
        code: "invalid-rule",
        ruleId: looseId.success ? looseId.data.id : null,
        message: parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; "),
      });
      continue;
    }
    const warning = catalogueWarning(parsed.data, catalogue);
    if (warning === null && kept.length >= MAX_CONDITIONAL_RULES) {
      warnings.push({
        code: "too-many-rules",
        ruleId: parsed.data.id,
        message: `Rule "${parsed.data.id}" is past the limit of ${String(MAX_CONDITIONAL_RULES)} rules`,
      });
    } else if (warning === null) {
      kept.push(parsed.data);
    } else {
      warnings.push(warning);
    }
  }
  kept.sort(compareRules);
  const rowRules = kept.filter((rule) => rule.scope === "row");
  const cellRulesByColumn = new Map<string, ConditionalRule[]>();
  for (const rule of kept) {
    if (rule.scope === "cell" && !cellRulesByColumn.has(rule.columnId)) {
      cellRulesByColumn.set(
        rule.columnId,
        kept.filter((candidate) => candidate.scope === "row" || candidate.columnId === rule.columnId),
      );
    }
  }
  return { compiled: { rules: kept, rowRules, cellRulesByColumn }, warnings };
}

/** `left operator right`. */
function compare(left: number, operator: ComparisonOperator, right: number): boolean {
  switch (operator) {
    case "gt":
      return left > right;
    case "gte":
      return left >= right;
    case "lt":
      return left < right;
    case "lte":
      return left <= right;
    case "eq":
      return left === right;
    case "neq":
      return left !== right;
  }
}

/** A cell value as a finite number, or `null`. */
function finiteNumber(value: CellScalar): number | null {
  const parsed = z.number().safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** A cell value as text for a text condition: strings as they are, numbers and booleans written plainly. */
function textOf(value: CellScalar): string {
  if (value === null || value === undefined) {
    return "";
  }
  return String(value);
}

/** Whether `text` matches a text condition. */
function matchesText(text: string, operator: Extract<Condition, { kind: "text" }>): boolean {
  const subject = operator.caseSensitive ? text : text.toLocaleLowerCase();
  const needle = operator.caseSensitive ? operator.value : operator.value.toLocaleLowerCase();
  switch (operator.operator) {
    case "equals":
      return subject === needle;
    case "notEquals":
      return subject !== needle;
    case "contains":
      return subject.includes(needle);
    case "notContains":
      return !subject.includes(needle);
    case "startsWith":
      return subject.startsWith(needle);
    case "endsWith":
      return subject.endsWith(needle);
    case "empty":
      return text.trim() === "";
    case "notEmpty":
      return text.trim() !== "";
  }
}

/** Whether a rule's condition holds for one row. A failing formula or a missing predicate does not match. */
function conditionHolds<TRow>(
  rule: ConditionalRule,
  context: ConditionContext<TRow>,
  ports: ConditionalFormattingPorts<TRow>,
): boolean {
  const { condition } = rule;
  const value = context.getValue(rule.columnId);
  switch (condition.kind) {
    case "text":
      return matchesText(textOf(value), condition);
    case "formula": {
      const result = ports.formula?.evaluate(condition.expression, context);
      return result !== undefined && result.ok && result.value;
    }
    case "predicate": {
      const predicate = ports.predicates?.get(condition.predicateId);
      return predicate !== undefined && predicate(context);
    }
    default:
      return numericConditionHolds(condition, finiteNumber(value), context);
  }
}

/** Whether a numeric condition holds for `number` (`null` when the value is not a finite number, which never matches). */
function numericConditionHolds<TRow>(
  condition: Extract<Condition, { kind: "threshold" | "range" | "dateRange" | "percentage" }>,
  number: number | null,
  context: ConditionContext<TRow>,
): boolean {
  if (number === null) {
    return false;
  }
  switch (condition.kind) {
    case "threshold":
      return compare(number, condition.operator, condition.value);
    case "range":
      return (number >= condition.min && number <= condition.max) !== condition.negate;
    case "dateRange":
      return (condition.from === null || number >= condition.from) && (condition.to === null || number < condition.to);
    case "percentage": {
      const reference =
        condition.of.kind === "constant" ? condition.of.value : finiteNumber(context.getValue(condition.of.columnId));
      return (
        reference !== null &&
        reference !== 0 &&
        compare((number / reference) * PERCENT_UNITS, condition.operator, condition.percent)
      );
    }
  }
}

/** Walks `rules` in order and merges the style facets of each match into a resolved style. */
function resolve<TRow>(
  rules: readonly ConditionalRule[],
  context: ConditionContext<TRow>,
  ports: ConditionalFormattingPorts<TRow>,
): ResolvedCellStyle {
  let tone: CellTone | null = null;
  let surface: ToneSurface | null = null;
  let weight: TextWeight | null = null;
  const ruleIds: string[] = [];
  for (const rule of rules) {
    if (!conditionHolds(rule, context, ports)) {
      continue;
    }
    ruleIds.push(rule.id);
    tone ??= rule.style.tone ?? null;
    surface ??= rule.style.surface ?? null;
    weight ??= rule.style.weight ?? null;
    if (rule.stopIfTrue) {
      break;
    }
  }
  return ruleIds.length === 0 ? NO_CONDITIONAL_STYLE : { tone, surface, weight, ruleIds };
}

/** The style of the cell in `columnId` of one row: its own cell rules and the row's rules, merged by priority. */
export function resolveCellStyle<TRow>(
  compiled: CompiledConditionalRules,
  columnId: string,
  context: ConditionContext<TRow>,
  ports: ConditionalFormattingPorts<TRow> = {},
): ResolvedCellStyle {
  return resolve(compiled.cellRulesByColumn.get(columnId) ?? compiled.rowRules, context, ports);
}

/** The style of a whole row: its row-scope rules only (a renderer puts it on the row element). */
export function resolveRowStyle<TRow>(
  compiled: CompiledConditionalRules,
  context: ConditionContext<TRow>,
  ports: ConditionalFormattingPorts<TRow> = {},
): ResolvedCellStyle {
  return resolve(compiled.rowRules, context, ports);
}
