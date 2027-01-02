// The formula syntax tree. It is generic over what a reference is: the parser gives A1 positions (`A1Reference`), and
// the engine binds them to row and column identities, so a sort never re-binds a formula. Every other node is the same
// in both, so one printer, one shifter and one evaluator serve them.

import type { FormulaErrorCode } from "./errors";

/** A cell reference as written: an optional sheet name, a zero-based position, and which parts `$` pins. */
export interface A1Reference {
  /** The sheet name as written, or `null` for the formula's own sheet. */
  readonly sheet: string | null;
  readonly column: number;
  readonly row: number;
  readonly absoluteColumn: boolean;
  readonly absoluteRow: boolean;
}

/** An operator between two operands, by Excel's precedence (lowest first): comparisons, `&`, `+ -`, `* /`, `^`. */
export type FormulaInfixOperator = "=" | "<>" | "<" | "<=" | ">" | ">=" | "&" | "+" | "-" | "*" | "/" | "^";

/** The comparison operators. */
export type FormulaComparisonOperator = "=" | "<>" | "<" | "<=" | ">" | ">=";

/** A sign before an operand. */
export type FormulaPrefixOperator = "+" | "-";

/** One node of a formula; `TReference` is what a reference holds. */
export type FormulaExpression<TReference> =
  | { readonly kind: "number"; readonly value: number }
  | { readonly kind: "text"; readonly value: string }
  | { readonly kind: "boolean"; readonly value: boolean }
  /** An error written into the formula, such as `#REF!` left by a reference that was shifted off the grid. */
  | { readonly kind: "error"; readonly code: FormulaErrorCode }
  | { readonly kind: "reference"; readonly reference: TReference }
  /** A rectangle between two corners, both included. Both corners are on the same sheet. */
  | { readonly kind: "range"; readonly start: TReference; readonly end: TReference }
  /** A named range, resolved when the formula is worked out (`#NAME?` while it is not defined). */
  | { readonly kind: "name"; readonly name: string }
  | { readonly kind: "prefix"; readonly operator: FormulaPrefixOperator; readonly operand: FormulaExpression<TReference> }
  /** `50%` is 0.5. */
  | { readonly kind: "percent"; readonly operand: FormulaExpression<TReference> }
  | {
      readonly kind: "infix";
      readonly operator: FormulaInfixOperator;
      readonly left: FormulaExpression<TReference>;
      readonly right: FormulaExpression<TReference>;
    }
  /** A function call; the name is upper case. */
  | { readonly kind: "call"; readonly name: string; readonly args: readonly FormulaExpression<TReference>[] };

/** A formula as the parser gives it: references are A1 positions. */
export type A1FormulaExpression = FormulaExpression<A1Reference>;

/**
 * The same tree with every reference replaced. `mapReference` turns one reference into a reference node, or into any
 * other node (such as `#REF!`); `mapRange` does the same for a range's two corners.
 */
export function mapFormulaReferences<TFrom, TTo>(
  expression: FormulaExpression<TFrom>,
  mapReference: (reference: TFrom) => FormulaExpression<TTo>,
  mapRange: (start: TFrom, end: TFrom) => FormulaExpression<TTo>,
): FormulaExpression<TTo> {
  const map = (node: FormulaExpression<TFrom>): FormulaExpression<TTo> => {
    switch (node.kind) {
      case "reference":
        return mapReference(node.reference);
      case "range":
        return mapRange(node.start, node.end);
      case "prefix":
        return { kind: "prefix", operator: node.operator, operand: map(node.operand) };
      case "percent":
        return { kind: "percent", operand: map(node.operand) };
      case "infix":
        return { kind: "infix", operator: node.operator, left: map(node.left), right: map(node.right) };
      case "call":
        return { kind: "call", name: node.name, args: node.args.map(map) };
      // Leaves hold no reference, so they are the same node in either tree.
      case "number":
        return { kind: "number", value: node.value };
      case "text":
        return { kind: "text", value: node.value };
      case "boolean":
        return { kind: "boolean", value: node.value };
      case "error":
        return { kind: "error", code: node.code };
      case "name":
        return { kind: "name", name: node.name };
    }
  };
  return map(expression);
}

/** Every reference and range corner in a tree, and every name it uses, in the order they are written. */
export interface FormulaReferences<TReference> {
  readonly references: readonly TReference[];
  readonly ranges: readonly { readonly start: TReference; readonly end: TReference }[];
  readonly names: readonly string[];
}

/** Collects what a tree refers to, without recursion's stack limits (the parser bounds depth, but this need not care). */
export function collectFormulaReferences<TReference>(expression: FormulaExpression<TReference>): FormulaReferences<TReference> {
  const references: TReference[] = [];
  const ranges: { readonly start: TReference; readonly end: TReference }[] = [];
  const names: string[] = [];
  const pending: FormulaExpression<TReference>[] = [expression];
  for (let node = pending.pop(); node !== undefined; node = pending.pop()) {
    switch (node.kind) {
      case "reference":
        references.push(node.reference);
        break;
      case "range":
        ranges.push({ start: node.start, end: node.end });
        break;
      case "name":
        names.push(node.name);
        break;
      case "prefix":
      case "percent":
        pending.push(node.operand);
        break;
      case "infix":
        pending.push(node.right, node.left);
        break;
      case "call":
        // Pushed last to first, so the first argument is visited first.
        node.args.reduceRight((stack, arg) => {
          stack.push(arg);
          return stack;
        }, pending);
        break;
      case "number":
      case "text":
      case "boolean":
      case "error":
        break;
    }
  }
  return { references, ranges, names };
}
