// Works one formula tree out. Generic over what a reference is: the caller's context reads a reference's value, a
// range's cells and a named range, so the same evaluator serves A1 trees in tests and id-bound trees in the engine.
// Bounded: every node and every range cell is a step, and past `maxEvaluationSteps` the formula gives `#NUM!`. It
// never throws, and it runs no JavaScript from the formula: no eval, no Function.

import { decimalAdd, decimalDivide, decimalMultiply, decimalSubtract } from "./decimal";
import { formulaError, type FormulaErrorValue } from "./errors";
import { formulaScalarArgument, type FormulaArgument, type FormulaCells, type FormulaFunctionRegistry } from "./functions";
import type { FormulaLimits } from "./limits";
import type { FormulaComparisonOperator, FormulaExpression, FormulaInfixOperator } from "./syntax";
import {
  formulaBooleanValue,
  coerceFormulaNumber,
  formatFormulaValue,
  formulaNumberValue,
  formulaTextValue,
  type FormulaValue,
} from "./values";

/** What a range or a named range reads as: its cells, or why it cannot be read (`#REF!`, `#NAME?`, `#NUM!`). */
export type FormulaCellsOutcome = FormulaCells | FormulaErrorValue;

/** How a formula reads the sheet around it. */
export interface FormulaEvaluationContext<TReference> {
  /** The value a reference shows; `#REF!` when it points at nothing. */
  readonly valueOf: (reference: TReference) => FormulaValue;
  /** A range's cells, row by row; an error when a corner is gone or the range covers more than `maxRangeCells`. */
  readonly cellsOf: (start: TReference, end: TReference) => FormulaCellsOutcome;
  /** A named range's cells; `#NAME?` while the name is not defined. */
  readonly cellsOfName: (name: string) => FormulaCellsOutcome;
  readonly functions: FormulaFunctionRegistry;
  readonly limits: FormulaLimits;
}

/** Raised when a formula runs out of steps; caught by `evaluateFormula`, never by a caller. */
class OutOfSteps extends Error {
  public constructor() {
    super("formula evaluation step limit");
  }
}

/** `0^0` and `0^-1` are errors, as in Excel; NaN (a negative base with a fractional power) and overflow are `#NUM!`. */
function power(base: number, exponent: number): FormulaValue {
  if (base === 0 && exponent === 0) {
    return formulaError("#NUM!", "number-out-of-range");
  }
  if (base === 0 && exponent < 0) {
    return formulaError("#DIV/0!", "divide-by-zero");
  }
  return formulaNumberValue(base ** exponent);
}

/** One arithmetic operator applied to two numbers, in exact decimal where it matters. */
function arithmetic(operator: "+" | "-" | "*" | "/" | "^", left: number, right: number): FormulaValue {
  switch (operator) {
    case "+":
      return formulaNumberValue(decimalAdd(left, right));
    case "-":
      return formulaNumberValue(decimalSubtract(left, right));
    case "*":
      return formulaNumberValue(decimalMultiply(left, right));
    case "/":
      return right === 0 ? formulaError("#DIV/0!", "divide-by-zero") : formulaNumberValue(decimalDivide(left, right));
    case "^":
      return power(left, right);
  }
}

/** Mixed kinds order number < text < logical, as in Excel. */
const KIND_RANK: Readonly<Record<"number" | "text" | "boolean", number>> = { number: 0, text: 1, boolean: 2 };

/** An empty value compares as the other side's empty: 0, "" or FALSE. */
function emptyLike(other: FormulaValue): FormulaValue {
  if (other.kind === "text") {
    return formulaTextValue("");
  }
  return other.kind === "boolean" ? formulaBooleanValue(false) : formulaNumberValue(0);
}

/** How two values that are not errors order: negative, zero or positive. Text compares without case. */
function order(left: FormulaValue, right: FormulaValue): number {
  const a = left.kind === "empty" ? emptyLike(right) : left;
  const b = right.kind === "empty" ? emptyLike(left) : right;
  if (a.kind === "number" && b.kind === "number") {
    return Math.sign(a.value - b.value);
  }
  if (a.kind === "text" && b.kind === "text") {
    return a.value.localeCompare(b.value, undefined, { sensitivity: "base" });
  }
  if (a.kind === "boolean" && b.kind === "boolean") {
    return Number(a.value) - Number(b.value);
  }
  return Math.sign(rankOf(a) - rankOf(b));
}

/** The kind rank of a value that is a number, text or logical (an empty one compares as a number). */
function rankOf(value: FormulaValue): number {
  return value.kind === "text" || value.kind === "boolean" ? KIND_RANK[value.kind] : KIND_RANK.number;
}

/** Whether an order meets a comparison. */
function meets(operator: FormulaComparisonOperator, result: number): boolean {
  switch (operator) {
    case "=":
      return result === 0;
    case "<>":
      return result !== 0;
    case "<":
      return result < 0;
    case "<=":
      return result <= 0;
    case ">":
      return result > 0;
    case ">=":
      return result >= 0;
  }
}

/** Narrows an infix operator to a comparison. */
function isComparison(operator: FormulaInfixOperator): operator is FormulaComparisonOperator {
  return operator === "=" || operator === "<>" || operator === "<" || operator === "<=" || operator === ">" || operator === ">=";
}

/** An infix operator applied to two values; the left error wins, then the right. */
function applyInfix(operator: FormulaInfixOperator, left: FormulaValue, right: FormulaValue): FormulaValue {
  if (left.kind === "error") {
    return left;
  }
  if (right.kind === "error") {
    return right;
  }
  if (operator === "&") {
    return formulaTextValue(formatFormulaValue(left) + formatFormulaValue(right));
  }
  if (isComparison(operator)) {
    return formulaBooleanValue(meets(operator, order(left, right)));
  }
  const a = coerceFormulaNumber(left);
  if (!a.ok) {
    return a.error;
  }
  const b = coerceFormulaNumber(right);
  return b.ok ? arithmetic(operator, a.value, b.value) : b.error;
}

/** The value of cells in a value position: a single cell is its value; more is `#VALUE!`; an error stays. */
function cellsAsValue(cells: FormulaCellsOutcome): FormulaValue {
  return cells.kind === "error" ? cells : formulaScalarArgument(cells);
}

/** Works out one tree with a shared step budget. */
class Evaluation<TReference> {
  private steps = 0;

  public constructor(private readonly context: FormulaEvaluationContext<TReference>) {}

  /** Counts `count` steps; past the budget the whole evaluation stops. */
  private spend(count: number): void {
    this.steps += count;
    if (this.steps > this.context.limits.maxEvaluationSteps) {
      throw new OutOfSteps();
    }
  }

  /** Reads cells, counting one step per cell. */
  private read(cells: FormulaCellsOutcome): FormulaCellsOutcome {
    if (cells.kind === "cells") {
      this.spend(cells.values.length);
    }
    return cells;
  }

  public value(node: FormulaExpression<TReference>): FormulaValue {
    this.spend(1);
    switch (node.kind) {
      case "number":
        return formulaNumberValue(node.value);
      case "text":
        return formulaTextValue(node.value);
      case "boolean":
        return formulaBooleanValue(node.value);
      case "error":
        return formulaError(node.code, "literal");
      case "reference":
        return this.context.valueOf(node.reference);
      case "range": {
        const cells = this.read(this.context.cellsOf(node.start, node.end));
        return cells.kind === "error" ? cells : formulaError("#VALUE!", "range-in-value-position");
      }
      case "name":
        return cellsAsValue(this.read(this.context.cellsOfName(node.name)));
      case "prefix": {
        const operand = coerceFormulaNumber(this.value(node.operand));
        if (!operand.ok) {
          return operand.error;
        }
        return formulaNumberValue(node.operator === "-" ? -operand.value : operand.value);
      }
      case "percent": {
        const operand = coerceFormulaNumber(this.value(node.operand));
        return operand.ok ? formulaNumberValue(decimalDivide(operand.value, 100)) : operand.error;
      }
      case "infix":
        return applyInfix(node.operator, this.value(node.left), this.value(node.right));
      case "call":
        return this.call(node.name, node.args);
    }
  }

  /** One argument as a function receives it: references, ranges and names as their cells, anything else as a value. */
  private argument(node: FormulaExpression<TReference>): FormulaArgument {
    switch (node.kind) {
      case "reference":
        this.spend(1);
        return { kind: "cells", rows: 1, columns: 1, values: [this.context.valueOf(node.reference)] };
      case "range":
      case "name": {
        this.spend(1);
        const cells = this.read(
          node.kind === "range" ? this.context.cellsOf(node.start, node.end) : this.context.cellsOfName(node.name),
        );
        return cells.kind === "error" ? { kind: "value", value: cells } : cells;
      }
      case "number":
      case "text":
      case "boolean":
      case "error":
      case "prefix":
      case "percent":
      case "infix":
      case "call":
        return { kind: "value", value: this.value(node) };
    }
  }

  private call(name: string, argNodes: readonly FormulaExpression<TReference>[]): FormulaValue {
    const definition = this.context.functions.get(name);
    if (definition === undefined) {
      return formulaError("#NAME?", "unknown-function");
    }
    const tooMany = definition.maxArgs !== null && argNodes.length > definition.maxArgs;
    if (argNodes.length < definition.minArgs || tooMany) {
      return formulaError("#VALUE!", "argument-count");
    }
    return definition.call(argNodes.map((arg) => this.argument(arg)));
  }
}

/** Works out a formula tree against `context`. Past the step budget the result is `#NUM!`. */
export function evaluateFormula<TReference>(
  expression: FormulaExpression<TReference>,
  context: FormulaEvaluationContext<TReference>,
): FormulaValue {
  try {
    return new Evaluation(context).value(expression);
  } catch (error) {
    // The evaluator throws only OutOfSteps; anything else came from a consumer's function that broke its contract.
    return error instanceof OutOfSteps ? formulaError("#NUM!", "step-limit") : formulaError("#VALUE!", "function-failed");
  }
}
