// Runtime checks that narrow. A zod schema does the looking; the guard carries the result to the type checker.

import { z } from "zod";

const NumberValueSchema = z.union([z.number(), z.nan(), z.literal([Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])]);

/** `true` for a primitive string. */
export function isText<Value>(value: Value): value is Value & string {
  return z.string().safeParse(value).success;
}

/** `true` for a primitive number, `NaN` and the infinities included. */
export function isNumberValue<Value>(value: Value): value is Value & number {
  return NumberValueSchema.safeParse(value).success;
}

/** `true` for `true` and `false`. */
export function isBooleanValue<Value>(value: Value): value is Value & boolean {
  return z.boolean().safeParse(value).success;
}

/** `true` for a bigint. */
export function isBigIntValue<Value>(value: Value): value is Value & bigint {
  return z.bigint().safeParse(value).success;
}
