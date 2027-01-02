// Reads a formula into its syntax tree by recursive descent, with Excel's precedence (lowest first): comparisons,
// `&`, `+ -`, `* /`, `^` (right to left), signs, `%`, then numbers, text, logicals, errors, references, ranges, names,
// brackets and function calls. Bounded: a formula longer than `maxFormulaLength`, or nested deeper than
// `maxParseDepth`, is refused before it can exhaust the stack. Pure; it never throws.

import { isFormulaLogicalLiteral } from "./a1";
import { DEFAULT_FORMULA_LIMITS, type FormulaLimits } from "./limits";
import type { A1FormulaExpression, A1Reference, FormulaInfixOperator } from "./syntax";
import { tokenizeFormula, type FormulaToken } from "./tokenizer";

/** Why a formula could not be read: bad syntax, too long, or nested too deeply. */
export type FormulaParseFailure = "syntax" | "too-long" | "too-deep";

/** A parsed formula, or why it could not be parsed. */
export type FormulaParseOutcome =
  | { readonly ok: true; readonly expression: A1FormulaExpression }
  | { readonly ok: false; readonly reason: FormulaParseFailure };

/** The operators of each precedence level that reads left to right, lowest first. */
const LEFT_ASSOCIATIVE_LEVELS: readonly (readonly FormulaInfixOperator[])[] = [
  ["=", "<>", "<", "<=", ">", ">="],
  ["&"],
  ["+", "-"],
  ["*", "/"],
];

/** Raised inside the reader when the nesting passes the limit; caught by `parseFormula`, never by a caller. */
class TooDeep extends Error {
  public constructor() {
    super("formula nested too deeply");
  }
}

/** A recursive-descent reader over the tokens. Every method returns `null` on a syntax error. */
class FormulaReader {
  private position = 0;
  private depth = 0;

  public constructor(
    private readonly tokens: readonly FormulaToken[],
    private readonly maxDepth: number,
  ) {}

  /** The whole formula, or `null` when tokens are left over. */
  public readFormula(): A1FormulaExpression | null {
    const expression = this.readLevel(0);
    return expression !== null && this.position === this.tokens.length ? expression : null;
  }

  /** Reads one nested part, counting its depth; past the limit the whole parse stops. */
  private nested(read: () => A1FormulaExpression | null): A1FormulaExpression | null {
    if (this.depth >= this.maxDepth) {
      throw new TooDeep();
    }
    this.depth += 1;
    const expression = read();
    this.depth -= 1;
    return expression;
  }

  /** The next token's operator text, or `null` when the next token is not an operator. */
  private peekOperator(): string | null {
    const token = this.tokens.at(this.position);
    return token?.kind === "operator" ? token.text : null;
  }

  /** Consumes the next token when it is the operator `text`. */
  private accept(text: string): boolean {
    if (this.peekOperator() !== text) {
      return false;
    }
    this.position += 1;
    return true;
  }

  /** One left-to-right precedence level; past the last one, `^`. */
  private readLevel(level: number): A1FormulaExpression | null {
    const operators = LEFT_ASSOCIATIVE_LEVELS.at(level);
    if (operators === undefined) {
      return this.readPower();
    }
    let left = this.readLevel(level + 1);
    while (left !== null) {
      const text = this.peekOperator();
      const operator = operators.find((candidate) => candidate === text);
      if (operator === undefined) {
        return left;
      }
      this.position += 1;
      const right = this.readLevel(level + 1);
      left = right === null ? null : { kind: "infix", operator, left, right };
    }
    return null;
  }

  /** `^` groups to the right: 2^3^2 is 2^(3^2). */
  private readPower(): A1FormulaExpression | null {
    const base = this.readPrefix();
    if (base === null || !this.accept("^")) {
      return base;
    }
    const exponent = this.nested(() => this.readPower());
    return exponent === null ? null : { kind: "infix", operator: "^", left: base, right: exponent };
  }

  /** Signs bind tighter than `^`, as in Excel: -2^2 is 4. */
  private readPrefix(): A1FormulaExpression | null {
    const text = this.peekOperator();
    if (text !== "-" && text !== "+") {
      return this.readPercent();
    }
    this.position += 1;
    const operand = this.nested(() => this.readPrefix());
    return operand === null ? null : { kind: "prefix", operator: text, operand };
  }

  /** Any number of `%` after an operand: 50%% is 0.005. */
  private readPercent(): A1FormulaExpression | null {
    let operand = this.readPrimary();
    while (operand !== null && this.accept("%")) {
      operand = { kind: "percent", operand };
    }
    return operand;
  }

  private readPrimary(): A1FormulaExpression | null {
    const token = this.tokens.at(this.position);
    if (token === undefined) {
      return null;
    }
    this.position += 1;
    switch (token.kind) {
      case "number":
        return { kind: "number", value: token.value };
      case "text":
        return { kind: "text", value: token.value };
      case "error":
        return { kind: "error", code: token.code };
      case "reference":
        return this.readReference(token.reference);
      case "name":
        return this.readName(token.text);
      case "operator":
        return token.text === "(" ? this.nested(() => this.readParenthesised()) : null;
    }
  }

  /** A reference, or a range when `:` and a second corner follow. The end may repeat the start's sheet, no other. */
  private readReference(start: A1Reference): A1FormulaExpression | null {
    if (!this.accept(":")) {
      return { kind: "reference", reference: start };
    }
    const token = this.tokens.at(this.position);
    if (token?.kind !== "reference" || !sameSheet(start.sheet, token.reference.sheet)) {
      return null;
    }
    this.position += 1;
    return { kind: "range", start, end: { ...token.reference, sheet: start.sheet } };
  }

  /** A function call when `(` follows; else TRUE, FALSE or a named range. */
  private readName(text: string): A1FormulaExpression | null {
    if (this.accept("(")) {
      return this.nested(() => this.readCall(text.toUpperCase()));
    }
    if (isFormulaLogicalLiteral(text)) {
      return { kind: "boolean", value: text.toUpperCase() === "TRUE" };
    }
    return { kind: "name", name: text };
  }

  private readCall(name: string): A1FormulaExpression | null {
    const args: A1FormulaExpression[] = [];
    if (this.accept(")")) {
      return { kind: "call", name, args };
    }
    for (;;) {
      const arg = this.readLevel(0);
      if (arg === null) {
        return null;
      }
      args.push(arg);
      if (this.accept(")")) {
        return { kind: "call", name, args };
      }
      if (!this.accept(",")) {
        return null;
      }
    }
  }

  private readParenthesised(): A1FormulaExpression | null {
    const inner = this.readLevel(0);
    return inner !== null && this.accept(")") ? inner : null;
  }
}

/** Whether a range's end corner is on its start's sheet: unqualified, or naming the same sheet (any case). */
function sameSheet(start: string | null, end: string | null): boolean {
  return end === null || (start !== null && start.toUpperCase() === end.toUpperCase());
}

/** Whether cell text is a formula: it starts with `=` and has something after it. */
export function isFormulaText(text: string): boolean {
  return text.length > 1 && text.startsWith("=");
}

/** Reads a formula (`=` included) into its tree, or says why it cannot be read. */
export function parseFormula(text: string, limits: FormulaLimits = DEFAULT_FORMULA_LIMITS): FormulaParseOutcome {
  if (text.length > limits.maxFormulaLength) {
    return { ok: false, reason: "too-long" };
  }
  const tokens = isFormulaText(text) ? tokenizeFormula(text.slice(1), limits) : null;
  if (tokens === null || tokens.length === 0) {
    return { ok: false, reason: "syntax" };
  }
  try {
    const expression = new FormulaReader(tokens, limits.maxParseDepth).readFormula();
    return expression === null ? { ok: false, reason: "syntax" } : { ok: true, expression };
  } catch {
    // Only TooDeep is thrown inside the reader.
    return { ok: false, reason: "too-deep" };
  }
}
