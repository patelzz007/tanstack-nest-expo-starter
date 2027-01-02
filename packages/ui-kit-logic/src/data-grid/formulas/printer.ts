// Writes a syntax tree back as formula text, with exactly the brackets its meaning needs, so printing and re-parsing
// gives the same tree. How a reference is written is the caller's: A1 for a parsed tree, or the current A1 address of
// a bound reference.

import { formatA1Position, formatFormulaSheetQualifier } from "./a1";
import type { A1FormulaExpression, A1Reference, FormulaExpression, FormulaInfixOperator } from "./syntax";

/** Writes one reference; `withSheet` is false for a range's end corner, whose sheet the start already names. */
export type FormulaReferenceWriter<TReference> = (reference: TReference, withSheet: boolean) => string;

/** How tightly each operator binds; higher binds tighter. */
const INFIX_PRECEDENCE: Readonly<Record<FormulaInfixOperator, number>> = {
  "=": 1,
  "<>": 1,
  "<": 1,
  "<=": 1,
  ">": 1,
  ">=": 1,
  "&": 2,
  "+": 3,
  "-": 3,
  "*": 4,
  "/": 4,
  "^": 5,
};
const PREFIX_PRECEDENCE = 6;
const PERCENT_PRECEDENCE = 7;
const ATOM_PRECEDENCE = 8;

/** How tightly a node binds, to decide whether it needs brackets inside another. */
function precedenceOf<TReference>(node: FormulaExpression<TReference>): number {
  switch (node.kind) {
    case "infix":
      return INFIX_PRECEDENCE[node.operator];
    case "prefix":
      return PREFIX_PRECEDENCE;
    case "percent":
      return PERCENT_PRECEDENCE;
    case "number":
    case "text":
    case "boolean":
    case "error":
    case "reference":
    case "range":
    case "name":
    case "call":
      return ATOM_PRECEDENCE;
  }
}

/** `text` in brackets when `wrap` holds. */
function bracket(text: string, wrap: boolean): string {
  return wrap ? `(${text})` : text;
}

/** Writes a tree as a formula body (no `=`), writing references with `writeReference`. */
export function printFormulaExpression<TReference>(
  expression: FormulaExpression<TReference>,
  writeReference: FormulaReferenceWriter<TReference>,
): string {
  const write = (node: FormulaExpression<TReference>): string => {
    switch (node.kind) {
      case "number":
        return String(node.value);
      case "text":
        return `"${node.value.replaceAll('"', '""')}"`;
      case "boolean":
        return node.value ? "TRUE" : "FALSE";
      case "error":
        return node.code;
      case "reference":
        return writeReference(node.reference, true);
      case "range":
        return `${writeReference(node.start, true)}:${writeReference(node.end, false)}`;
      case "name":
        return node.name;
      case "prefix":
        return `${node.operator}${bracket(write(node.operand), precedenceOf(node.operand) < PREFIX_PRECEDENCE)}`;
      case "percent":
        return `${bracket(write(node.operand), precedenceOf(node.operand) < PERCENT_PRECEDENCE)}%`;
      case "infix": {
        const own = INFIX_PRECEDENCE[node.operator];
        // `^` groups to the right, every other operator to the left; the side that groups away needs brackets at equal strength.
        const rightAssociative = node.operator === "^";
        const leftPrecedence = precedenceOf(node.left);
        const rightPrecedence = precedenceOf(node.right);
        const left = bracket(write(node.left), leftPrecedence < own || (rightAssociative && leftPrecedence === own));
        const right = bracket(write(node.right), rightPrecedence < own || (!rightAssociative && rightPrecedence === own));
        return `${left}${node.operator}${right}`;
      }
      case "call":
        return `${node.name}(${node.args.map(write).join(",")})`;
    }
  };
  return write(expression);
}

/** Writes an A1 reference: `Sheet2!$B$2`, or `B$2` on the formula's own sheet. */
export function writeA1Reference(reference: A1Reference, withSheet: boolean): string {
  const qualifier = withSheet && reference.sheet !== null ? formatFormulaSheetQualifier(reference.sheet) : "";
  return `${qualifier}${formatA1Position(reference.column, reference.row, reference.absoluteColumn, reference.absoluteRow)}`;
}

/** Writes a parsed tree back as formula text, `=` included. */
export function printA1Formula(expression: A1FormulaExpression): string {
  return `=${printFormulaExpression(expression, writeA1Reference)}`;
}
