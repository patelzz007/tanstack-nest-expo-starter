// Client-side evaluation of a grid query's `where` (#51, spec §5.3 FIL-001 to FIL-013). It evaluates the plan that
// `planGridQuery` in `@repo/contracts` makes, the same plan a server translates, so both sides apply one definition of
// each operator (see that file's header for the rules). A predicate is compiled once: operands are read and typed then,
// and each row only reads its cells.

import { foldGridText, type GridFilterCondition, type GridPredicate } from "@repo/contracts";
import { z } from "zod";

import { type GridCatalogField, type GridCell, type GridFieldCatalog, readGridCell } from "./grid-field";

/** Whether a row passes. */
export type GridRowMatcher<TRow> = (row: TRow) => boolean;
/** Whether a cell passes one condition. */
type CellMatcher = (cell: GridCell) => boolean;

const NumberOperand = z.number();

/** The value a cell is compared by: folded text, a number, a flag, a date or a key; `null` for an empty cell or a list. */
function cellKey(cell: GridCell): string | number | boolean | null {
  switch (cell.kind) {
    case "text":
      return cell.folded;
    case "number":
    case "boolean":
    case "date":
    case "key":
      return cell.value;
    case "empty":
    case "list":
      return null;
  }
}

/** Whether the cell holds one of `values` (any of a list's values). */
function cellIn(values: ReadonlySet<string | number | boolean>): CellMatcher {
  return (cell: GridCell): boolean => {
    if (cell.kind === "list") return cell.values.some((value: string | number): boolean => values.has(value));
    const key = cellKey(cell);
    return key !== null && values.has(key);
  };
}

/** Whether the folded text of the cell passes `test`; only text cells can. */
function textTest(test: (text: string) => boolean): CellMatcher {
  return (cell: GridCell): boolean => cell.kind === "text" && test(cell.folded);
}

/** Whether a number or date cell compares with the operand as `accept` wants; `accept` gets the sign of cell − operand. */
function orderTest(operand: string | number, accept: (sign: number) => boolean): CellMatcher {
  const number = NumberOperand.safeParse(operand);
  if (number.success) return (cell: GridCell): boolean => cell.kind === "number" && accept(Math.sign(cell.value - number.data));
  // Not a number, so the text of a calendar day.
  const day = String(operand);
  return (cell: GridCell): boolean => cell.kind === "date" && accept(compareText(cell.value, day));
}

/** −1, 0 or 1 as `left` sorts before, with or after `right`, by code unit. */
function compareText(left: string, right: string): number {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

/** The matcher of a positive operator; a negation is its complement. */
function positiveMatcher(condition: GridFilterCondition): CellMatcher {
  switch (condition.operator) {
    case "eq":
    case "neq":
      return cellIn(new Set([condition.value]));
    case "in":
    case "notIn":
      return cellIn(new Set(condition.values));
    case "contains":
    case "notContains": {
      const { value } = condition;
      return textTest((text: string): boolean => text.includes(value));
    }
    case "startsWith": {
      const { value } = condition;
      return textTest((text: string): boolean => text.startsWith(value));
    }
    case "endsWith": {
      const { value } = condition;
      return textTest((text: string): boolean => text.endsWith(value));
    }
    case "lt":
      return orderTest(condition.value, (sign: number): boolean => sign < 0);
    case "lte":
      return orderTest(condition.value, (sign: number): boolean => sign <= 0);
    case "gt":
      return orderTest(condition.value, (sign: number): boolean => sign > 0);
    case "gte":
      return orderTest(condition.value, (sign: number): boolean => sign >= 0);
    case "between": {
      const from = orderTest(condition.from, (sign: number): boolean => sign >= 0);
      const to = orderTest(condition.to, (sign: number): boolean => sign <= 0);
      return (cell: GridCell): boolean => from(cell) && to(cell);
    }
    case "isEmpty":
    case "isNotEmpty":
      return (cell: GridCell): boolean => cell.kind === "empty";
  }
}

/** Whether the operator is the complement of a positive one. */
function isNegation(condition: GridFilterCondition): boolean {
  return (
    condition.operator === "neq" ||
    condition.operator === "notIn" ||
    condition.operator === "notContains" ||
    condition.operator === "isNotEmpty"
  );
}

/** The matcher of one condition, on a cell already read. */
export function compileGridCondition(condition: GridFilterCondition): (cell: GridCell) => boolean {
  const positive = positiveMatcher(condition);
  return isNegation(condition) ? (cell: GridCell): boolean => !positive(cell) : positive;
}

/** The texts a cell offers the search, folded. Numbers, instants and flags are not searched. */
function searchTexts(cell: GridCell): readonly string[] {
  if (cell.kind === "text") return [cell.folded];
  if (cell.kind === "key" || cell.kind === "date") return [foldGridText(String(cell.value))];
  if (cell.kind === "list") return cell.values.map((value: string | number): string => foldGridText(String(value)));
  return [];
}

/** The fields of the catalogue that `ids` name, in that order; an id the catalogue lacks is skipped. */
function catalogFields<TRow>(catalog: GridFieldCatalog<TRow>, ids: readonly string[]): GridCatalogField<TRow>[] {
  return ids
    .map((id: string): GridCatalogField<TRow> | undefined => catalog.get(id))
    .filter((field: GridCatalogField<TRow> | undefined): field is GridCatalogField<TRow> => field !== undefined);
}

/**
 * The matcher of a predicate over the catalogue's fields. `null` matches every row. A condition on a field the catalogue
 * lacks matches no row: a plan made from the same catalogue never has one.
 */
export function compileGridPredicate<TRow>(
  predicate: GridPredicate | null,
  catalog: GridFieldCatalog<TRow>,
): GridRowMatcher<TRow> {
  if (predicate === null) return (): boolean => true;
  switch (predicate.kind) {
    case "all":
    case "any": {
      const children = predicate.children.map((child: GridPredicate): GridRowMatcher<TRow> =>
        compileGridPredicate(child, catalog),
      );
      return predicate.kind === "all"
        ? (row: TRow): boolean => children.every((child: GridRowMatcher<TRow>): boolean => child(row))
        : (row: TRow): boolean => children.some((child: GridRowMatcher<TRow>): boolean => child(row));
    }
    case "condition": {
      const field = catalog.get(predicate.condition.field);
      if (field === undefined) return (): boolean => false;
      const matches = compileGridCondition(predicate.condition);
      return (row: TRow): boolean => matches(readGridCell(field, row));
    }
    case "search": {
      const fields = catalogFields(catalog, predicate.fields);
      const { terms } = predicate;
      return (row: TRow): boolean => {
        const texts = fields.flatMap((field: GridCatalogField<TRow>): readonly string[] => searchTexts(readGridCell(field, row)));
        return terms.every((term: string): boolean => texts.some((text: string): boolean => text.includes(term)));
      };
    }
  }
}
