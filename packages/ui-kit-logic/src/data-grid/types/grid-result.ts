// Domain errors are values (ADR-0034): a use case returns a result, and only a broken invariant that would corrupt
// selection or editing throws (ADR-0039).

/** A value, or the error that stood in its way. */
export type GridResult<TValue, TError> =
  | { readonly ok: true; readonly value: TValue }
  | { readonly ok: false; readonly error: TError };

/** A successful result. */
export function gridOk<TValue>(value: TValue): { readonly ok: true; readonly value: TValue } {
  return { ok: true, value };
}

/** A failed result. */
export function gridErr<TError>(error: TError): { readonly ok: false; readonly error: TError } {
  return { ok: false, error };
}

/** Whether a result holds a value. */
export function isGridOk<TValue, TError>(
  result: GridResult<TValue, TError>,
): result is { readonly ok: true; readonly value: TValue } {
  return result.ok;
}
