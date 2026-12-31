// The function registry and the functions of the first release: SUM, AVERAGE, MIN, MAX, COUNT, COUNTA, IF, IFERROR,
// AND, OR, NOT, ROUND, ABS and CONCAT. A function is a plain record (name, arity, call), so a consumer adds one by
// building a registry with it, without touching the parser, the evaluator or a spreadsheet component.
//
// Arguments arrive evaluated. A reference or range arrives as its cells, so an aggregate can skip text and empty cells
// as spreadsheets do (`SUM(A1:A3)` ignores text; `SUM("x")` is `#VALUE!`).

import { decimalAverage, decimalRound, decimalSum } from "./decimal";
import { formulaError, type FormulaErrorValue } from "./errors";
import {
  formulaBooleanValue,
  coerceFormulaBoolean,
  coerceFormulaNumber,
  formatFormulaValue,
  formulaNumberValue,
  formulaTextValue,
  type FormulaValue,
  type FormulaNumberOutcome,
} from "./values";

/** A rectangle of cell values, row by row. */
export interface FormulaCells {
  readonly kind: "cells";
  readonly rows: number;
  readonly columns: number;
  readonly values: readonly FormulaValue[];
}

/** One evaluated argument: a single value, or the cells of a reference, range or named range. */
export type FormulaArgument = { readonly kind: "value"; readonly value: FormulaValue } | FormulaCells;

/** A function a formula may call. */
export interface FormulaFunction {
  /** The name a formula calls it by; matched in any case. */
  readonly name: string;
  readonly minArgs: number;
  /** The most arguments it takes; `null` for no limit. */
  readonly maxArgs: number | null;
  /** Works the result out. It never throws: a wrong input is an error value. */
  readonly call: (args: readonly FormulaArgument[]) => FormulaValue;
}

/** The functions a formula may call, by upper-case name. */
export type FormulaFunctionRegistry = ReadonlyMap<string, FormulaFunction>;

/** A registry of `functions`; a later function of the same name replaces an earlier one, so a consumer can override. */
export function createFormulaFunctionRegistry(functions: readonly FormulaFunction[]): FormulaFunctionRegistry {
  return new Map(functions.map((definition): [string, FormulaFunction] => [definition.name.toUpperCase(), definition]));
}

// ── Reading arguments ──────────────────────────────────────────────────────

/** A step that gives a result, or the error value the formula then shows. */
type Outcome<TResult> =
  | { readonly ok: true; readonly result: TResult }
  | { readonly ok: false; readonly error: FormulaErrorValue };

/** The single value an argument stands for: a one-cell reference is its value; a larger range is `#VALUE!`. */
export function formulaScalarArgument(arg: FormulaArgument | undefined): FormulaValue {
  if (arg === undefined) {
    return formulaError("#VALUE!", "argument-count");
  }
  if (arg.kind === "value") {
    return arg.value;
  }
  const [only, ...rest] = arg.values;
  return only === undefined || rest.length > 0 ? formulaError("#VALUE!", "range-in-value-position") : only;
}

/** The numbers an aggregate reads: from cells only real numbers count; a direct argument is coerced. Errors fail. */
function collectNumbers(args: readonly FormulaArgument[]): Outcome<number[]> {
  const numbers: number[] = [];
  for (const arg of args) {
    if (arg.kind === "value") {
      const number = coerceFormulaNumber(arg.value);
      if (!number.ok) {
        return { ok: false, error: number.error };
      }
      numbers.push(number.value);
      continue;
    }
    for (const value of arg.values) {
      if (value.kind === "error") {
        return { ok: false, error: value };
      }
      if (value.kind === "number") {
        numbers.push(value.value);
      }
    }
  }
  return { ok: true, result: numbers };
}

/** An aggregate over the numbers of its arguments. */
function aggregate(combine: (numbers: readonly number[]) => FormulaValue): FormulaFunction["call"] {
  return (args) => {
    const numbers = collectNumbers(args);
    return numbers.ok ? combine(numbers.result) : numbers.error;
  };
}

/** The extreme of some numbers by `better`, or 0 when there are none (as MIN and MAX give). */
function extreme(numbers: readonly number[], better: (candidate: number, best: number) => boolean): FormulaValue {
  let best: number | null = null;
  for (const number of numbers) {
    if (best === null || better(number, best)) {
      best = number;
    }
  }
  return formulaNumberValue(best ?? 0);
}

/** The logicals AND and OR read: from cells only logicals and numbers count; a direct argument is coerced. */
function collectFlags(args: readonly FormulaArgument[]): Outcome<boolean[]> {
  const flags: boolean[] = [];
  for (const arg of args) {
    const values = arg.kind === "value" ? [arg.value] : arg.values.filter(countsAsFlag);
    for (const value of values) {
      const flag = coerceFormulaBoolean(value);
      if (!flag.ok) {
        return { ok: false, error: flag.error };
      }
      flags.push(flag.value);
    }
  }
  return { ok: true, result: flags };
}

/** Whether a cell's value takes part in AND and OR: logicals, numbers and errors do; text and empty cells do not. */
function countsAsFlag(value: FormulaValue): boolean {
  return value.kind === "boolean" || value.kind === "number" || value.kind === "error";
}

/** A logical function over all its arguments; no logical at all is `#VALUE!`. */
function logical(combine: (flags: readonly boolean[]) => boolean): FormulaFunction["call"] {
  return (args) => {
    const flags = collectFlags(args);
    if (!flags.ok) {
      return flags.error;
    }
    return flags.result.length === 0 ? formulaError("#VALUE!", "wrong-type") : formulaBooleanValue(combine(flags.result));
  };
}

/** The first argument read as a number, then `apply`'d. */
function unaryNumber(apply: (number: number) => FormulaValue): FormulaFunction["call"] {
  return (args) => {
    const number = coerceFormulaNumber(formulaScalarArgument(args.at(0)));
    return number.ok ? apply(number.value) : number.error;
  };
}

/** Whether a direct argument counts for COUNT: a number, a logical or numeric text, but not an empty value. */
function countsAsNumber(value: FormulaValue): boolean {
  return value.kind !== "empty" && coerceFormulaNumber(value).ok;
}

// ── The functions ──────────────────────────────────────────────────────────

const SUM: FormulaFunction = {
  name: "SUM",
  minArgs: 1,
  maxArgs: null,
  call: aggregate((numbers) => formulaNumberValue(decimalSum(numbers))),
};

const AVERAGE: FormulaFunction = {
  name: "AVERAGE",
  minArgs: 1,
  maxArgs: null,
  call: aggregate((numbers) =>
    numbers.length === 0 ? formulaError("#DIV/0!", "divide-by-zero") : formulaNumberValue(decimalAverage(numbers)),
  ),
};

const MIN: FormulaFunction = {
  name: "MIN",
  minArgs: 1,
  maxArgs: null,
  call: aggregate((numbers) => extreme(numbers, (candidate, best) => candidate < best)),
};

const MAX: FormulaFunction = {
  name: "MAX",
  minArgs: 1,
  maxArgs: null,
  call: aggregate((numbers) => extreme(numbers, (candidate, best) => candidate > best)),
};

const COUNT: FormulaFunction = {
  name: "COUNT",
  minArgs: 1,
  maxArgs: null,
  call: (args) => {
    let count = 0;
    for (const arg of args) {
      const values =
        arg.kind === "value" ? [arg.value].filter(countsAsNumber) : arg.values.filter((value) => value.kind === "number");
      count += values.length;
    }
    return formulaNumberValue(count);
  },
};

const COUNTA: FormulaFunction = {
  name: "COUNTA",
  minArgs: 1,
  maxArgs: null,
  call: (args) => {
    let count = 0;
    for (const arg of args) {
      const values = arg.kind === "value" ? [arg.value] : arg.values;
      count += values.filter((value) => value.kind !== "empty").length;
    }
    return formulaNumberValue(count);
  },
};

const IF: FormulaFunction = {
  name: "IF",
  minArgs: 2,
  maxArgs: 3,
  call: (args) => {
    const condition = coerceFormulaBoolean(formulaScalarArgument(args.at(0)));
    if (!condition.ok) {
      return condition.error;
    }
    if (condition.value) {
      return formulaScalarArgument(args.at(1));
    }
    const otherwise = args.at(2);
    return otherwise === undefined ? formulaBooleanValue(false) : formulaScalarArgument(otherwise);
  },
};

const IFERROR: FormulaFunction = {
  name: "IFERROR",
  minArgs: 2,
  maxArgs: 2,
  call: (args) => {
    const value = formulaScalarArgument(args.at(0));
    return value.kind === "error" ? formulaScalarArgument(args.at(1)) : value;
  },
};

const AND: FormulaFunction = { name: "AND", minArgs: 1, maxArgs: null, call: logical((flags) => flags.every(Boolean)) };

const OR: FormulaFunction = { name: "OR", minArgs: 1, maxArgs: null, call: logical((flags) => flags.some(Boolean)) };

const NOT: FormulaFunction = {
  name: "NOT",
  minArgs: 1,
  maxArgs: 1,
  call: (args) => {
    const flag = coerceFormulaBoolean(formulaScalarArgument(args.at(0)));
    return flag.ok ? formulaBooleanValue(!flag.value) : flag.error;
  },
};

const ROUND: FormulaFunction = {
  name: "ROUND",
  minArgs: 1,
  maxArgs: 2,
  call: (args) => {
    const number = coerceFormulaNumber(formulaScalarArgument(args.at(0)));
    const placesArg = args.at(1);
    const places: FormulaNumberOutcome =
      placesArg === undefined ? { ok: true, value: 0 } : coerceFormulaNumber(formulaScalarArgument(placesArg));
    if (!number.ok) {
      return number.error;
    }
    return places.ok ? formulaNumberValue(decimalRound(number.value, Math.trunc(places.value))) : places.error;
  },
};

const ABS: FormulaFunction = {
  name: "ABS",
  minArgs: 1,
  maxArgs: 1,
  call: unaryNumber((number) => formulaNumberValue(Math.abs(number))),
};

const CONCAT: FormulaFunction = {
  name: "CONCAT",
  minArgs: 1,
  maxArgs: null,
  call: (args) => {
    const values = args.flatMap((arg) => (arg.kind === "value" ? [arg.value] : arg.values));
    const failed = values.find((value) => value.kind === "error");
    return failed ?? formulaTextValue(values.map(formatFormulaValue).join(""));
  },
};

/** The functions of the first release, in the order the docs list them. */
export const STANDARD_FORMULA_FUNCTIONS: readonly FormulaFunction[] = [
  SUM,
  AVERAGE,
  MIN,
  MAX,
  COUNT,
  COUNTA,
  IF,
  IFERROR,
  AND,
  OR,
  NOT,
  ROUND,
  ABS,
  CONCAT,
];

/** The registry of the first release's functions. */
export const DEFAULT_FORMULA_FUNCTIONS: FormulaFunctionRegistry = createFormulaFunctionRegistry(STANDARD_FORMULA_FUNCTIONS);
