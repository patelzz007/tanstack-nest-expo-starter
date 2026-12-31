// Reading a TanStack row's cells for the analytics domain. The features are not generic over the row type, so they
// name columns by id and read each value through the column's accessor (`row.getValue`). TanStack types that value
// as whatever is asked for, so each one is checked here: a value that is not a scalar (an object, a function) reads
// as invalid text, never as a silently coerced number.

import type { CellScalar, NumericCellInput } from "@repo/ui-kit-logic";
import type { Row, RowData } from "@tanstack/react-table";
import { z } from "zod";

import type { GridTableFeatures } from "../../grid-feature";

/** A scalar cell value. */
const CellScalarSchema = z.union([z.string(), z.number(), z.bigint(), z.boolean(), z.null(), z.undefined()]);

/** A value a numeric measure reads as it is. */
const NumericInputSchema = z.union([z.string(), z.number(), z.bigint(), z.null(), z.undefined()]);

/** What a value that is not a scalar reads as: text that no measure or key mistakes for a real value. */
const NOT_A_SCALAR = "[not a scalar]";

/** The value of `columnId` in `row`, as a scalar. */
export function readCell<TData extends RowData>(row: Row<GridTableFeatures, TData>, columnId: string): CellScalar {
  const parsed = CellScalarSchema.safeParse(row.getValue<CellScalar>(columnId));
  return parsed.success ? parsed.data : NOT_A_SCALAR;
}

/** A scalar as a numeric measure reads it: a boolean becomes text, which is reported as invalid. */
export function numericInput(value: CellScalar): NumericCellInput {
  const parsed = NumericInputSchema.safeParse(value);
  return parsed.success ? parsed.data : String(value);
}
