import type { ApiRefusal, ErrorCode, FieldErrors } from "@repo/contracts";

/**
 * A failure that the caller may know about: the code, the message and the field errors are sent as they are. Throw it
 * for everything a request can do wrong. Any other error is treated as a bug and reported without its details.
 */
export class ApiException extends Error {
  public override readonly name = "ApiException";

  public constructor(
    public readonly code: ErrorCode,
    message: string,
    public readonly fieldErrors: FieldErrors = {},
    /** Why a change was refused, as a code the client says in its reader's language; `null` when there is none. */
    public readonly refusal: ApiRefusal | null = null,
  ) {
    super(message);
  }
}
