// A grid request the engine will not run: a field the catalog lacks, a cursor it did not make, a bound passed. It
// carries the field errors the caller is told, and the API sends it as invalid input (VALIDATION_FAILED).
import type { ApiRefusal, FieldErrors } from "@repo/contracts";

/** A request the grid engine refuses, with the field errors that say why. */
export class GridRefusal extends Error {
  public override readonly name = "GridRefusal";
  public readonly code = "VALIDATION_FAILED";

  /** A refusal with its message and the errors of each field of the request. */
  public constructor(
    message: string,
    public readonly fieldErrors: FieldErrors = {},
    /** Why, as a code a client says in its reader's language, when the engine can name it. */
    public readonly refusal: ApiRefusal | null = null,
  ) {
    super(message);
  }
}
