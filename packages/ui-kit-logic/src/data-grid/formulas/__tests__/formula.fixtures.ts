// Arbitraries for the formula engine's property tests.

import * as fc from "fast-check";

import { isFormulaLogicalLiteral, looksLikeA1Reference } from "../a1";
import { FormulaErrorCodeSchema } from "../errors";
import type { A1FormulaExpression, A1Reference, FormulaInfixOperator } from "../syntax";

const NAME_TEXT = /^[A-Za-z_][A-Za-z0-9_.]{0,8}$/u;

const sheetName = fc.string({ minLength: 1, maxLength: 8 });
const reference = (sheet: string | null): fc.Arbitrary<A1Reference> =>
  fc.record({
    sheet: fc.constant(sheet),
    column: fc.nat({ max: 16_383 }),
    row: fc.nat({ max: 1_048_575 }),
    absoluteColumn: fc.boolean(),
    absoluteRow: fc.boolean(),
  });
const anySheet = fc.option(sheetName, { nil: null });
const name = fc.stringMatching(NAME_TEXT).filter((text) => !looksLikeA1Reference(text) && !isFormulaLogicalLiteral(text));
const infixOperator = fc.constantFrom<FormulaInfixOperator>("=", "<>", "<", "<=", ">", ">=", "&", "+", "-", "*", "/", "^");

const { expression } = fc.letrec<{ expression: A1FormulaExpression }>((tie) => ({
  expression: fc.oneof(
    { depthSize: "small", maxDepth: 5 },
    fc
      .double({ min: 0, noNaN: true, noDefaultInfinity: true })
      .filter((value) => !Object.is(value, -0))
      .map((value): A1FormulaExpression => ({ kind: "number", value })),
    fc.string().map((value): A1FormulaExpression => ({ kind: "text", value })),
    fc.boolean().map((value): A1FormulaExpression => ({ kind: "boolean", value })),
    fc.constantFrom(...FormulaErrorCodeSchema.options).map((code): A1FormulaExpression => ({ kind: "error", code })),
    anySheet.chain((sheet) => reference(sheet)).map((ref): A1FormulaExpression => ({ kind: "reference", reference: ref })),
    anySheet
      .chain((sheet) => fc.tuple(reference(sheet), reference(sheet)))
      .map(([start, end]): A1FormulaExpression => ({ kind: "range", start, end })),
    name.map((text): A1FormulaExpression => ({ kind: "name", name: text })),
    fc
      .tuple(fc.constantFrom<"+" | "-">("+", "-"), tie("expression"))
      .map(([operator, operand]): A1FormulaExpression => ({ kind: "prefix", operator, operand })),
    tie("expression").map((operand): A1FormulaExpression => ({ kind: "percent", operand })),
    fc
      .tuple(infixOperator, tie("expression"), tie("expression"))
      .map(([operator, left, right]): A1FormulaExpression => ({ kind: "infix", operator, left, right })),
    fc
      .tuple(
        name.map((text) => text.toUpperCase()),
        fc.array(tie("expression"), { maxLength: 3 }),
      )
      .map(([callName, args]): A1FormulaExpression => ({ kind: "call", name: callName, args })),
  ),
}));

/** Any syntax tree the parser can give, up to five levels deep. */
export const a1FormulaExpression: fc.Arbitrary<A1FormulaExpression> = expression;
