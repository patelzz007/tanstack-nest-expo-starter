import { describe, expect, it } from "vite-plus/test";

import { parseFormula } from "../parser";
import { printFormulaExpression } from "../printer";
import { collectFormulaReferences, mapFormulaReferences, type A1FormulaExpression, type A1Reference } from "../syntax";

/** Parses a formula the test knows to be valid. */
function parsed(text: string): A1FormulaExpression {
  const outcome = parseFormula(text);
  if (!outcome.ok) {
    throw new Error(`${text} parses`);
  }
  return outcome.expression;
}

/** A reference as `column,row`. */
function key(reference: A1Reference): string {
  return `${String(reference.column)},${String(reference.row)}`;
}

describe("mapFormulaReferences", () => {
  it("replaces every reference and range and copies every other node", () => {
    const tree = parsed('=SUM(A1:B2, -C3%, D4^2, "t", TRUE, #NUM!, Rate)');
    const mapped = mapFormulaReferences<A1Reference, string>(
      tree,
      (reference) => ({ kind: "reference", reference: key(reference) }),
      (start, end) => ({ kind: "range", start: key(start), end: key(end) }),
    );
    expect(printFormulaExpression(mapped, (reference) => `[${reference}]`)).toBe(
      'SUM([0,0]:[1,1],-[2,2]%,[3,3]^2,"t",TRUE,#NUM!,Rate)',
    );
  });
});

describe("collectFormulaReferences", () => {
  it("lists references, ranges and names in the order they are written", () => {
    const found = collectFormulaReferences(parsed("=A1+SUM(B1:B3,Rate)*-C1%+IF(D1,E1,Other)"));
    expect(found.references.map(key)).toEqual(["0,0", "2,0", "3,0", "4,0"]);
    expect(found.ranges.map((range) => `${key(range.start)}:${key(range.end)}`)).toEqual(["1,0:1,2"]);
    expect(found.names).toEqual(["Rate", "Other"]);
  });

  it("finds nothing in a formula of constants", () => {
    expect(collectFormulaReferences(parsed('=1&"a"=TRUE<>#REF!'))).toEqual({ references: [], ranges: [], names: [] });
  });
});
