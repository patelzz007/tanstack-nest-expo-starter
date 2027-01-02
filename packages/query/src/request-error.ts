import { type ApiError, type ApiRefusal, ERROR_STATUS, type ErrorCode, type FieldErrors, toFieldErrors } from "@repo/contracts";
import { z } from "zod";

/**
 * Why a call failed:
 * - `rejected`: the server answered with an error.
 * - `undelivered`: no complete answer of our API arrived, so it may or may not have done the work.
 * - `offline`: nothing was sent, because the device is offline and this call may not wait.
 * - `invalid`: nothing was sent, because the input does not match the contract.
 * - `unreadable`: our API answered with something that does not match the contract.
 * - `cancelled`: the caller stopped waiting, or the user signed out.
 */
export type FailureReason = "rejected" | "undelivered" | "offline" | "invalid" | "unreadable" | "cancelled";

const TOO_MANY_REQUESTS = 429;
const FIRST_SERVER_ERROR = 500;
/** There was no answer, so there is no status. */
const NO_STATUS = 0;

const MESSAGES: Readonly<Record<Exclude<FailureReason, "rejected">, string>> = {
  undelivered: "The server could not be reached",
  offline: "You are offline",
  invalid: "Some of the values are not valid",
  unreadable: "The server sent an answer this version of the app does not understand",
  cancelled: "The request was cancelled",
};

/** The one error every call fails with. It carries the error of the response envelope, or one of the same form. */
export class RequestError extends Error {
  public override readonly name = "RequestError";

  public constructor(
    public readonly reason: FailureReason,
    /** The HTTP status, or 0 when there was no answer. */
    public readonly status: number,
    private readonly error: ApiError,
    options?: ErrorOptions,
  ) {
    super(error.message, options);
  }

  public get code(): ErrorCode {
    return this.error.code;
  }

  /** Messages by input field, such as `body.title`. Empty unless the input was refused. */
  public get fieldErrors(): FieldErrors {
    return this.error.fieldErrors;
  }

  /** Why a change was refused, as a code a client says in its reader's language; `null` when the API gave none. */
  public get refusal(): ApiRefusal | null {
    return this.error.refusal ?? null;
  }

  /** Finds the request in the API's log. Empty when the API did not answer. */
  public get requestId(): string {
    return this.error.requestId;
  }

  /** Whether the same request could succeed later. A 4xx never does: the server understood it and said no. */
  public get retryable(): boolean {
    return this.reason === "undelivered" || (this.reason === "rejected" && this.status >= FIRST_SERVER_ERROR);
  }

  /**
   * Whether nobody has decided about the request yet: no answer arrived, or one that only says "not now", such as a 429,
   * a 503, or the 502 and 504 of a proxy whose API is away. A 500 is a decision, because the API tried and failed.
   */
  public get undecided(): boolean {
    if (this.reason !== "rejected") return this.reason === "undelivered";
    return this.status === TOO_MANY_REQUESTS || this.status > FIRST_SERVER_ERROR;
  }
}

/** Builds an error that did not come from the API, in the form the API would have used. */
function localError(reason: Exclude<FailureReason, "rejected">, status: number, code: ErrorCode, cause?: Error): RequestError {
  return new RequestError(reason, status, { code, message: MESSAGES[reason], fieldErrors: {}, requestId: "" }, { cause });
}

/** The server answered with the contract's error envelope. */
export function rejected(status: number, error: ApiError): RequestError {
  return new RequestError("rejected", status, error);
}

/** Something other than our API answered with an error status, such as a reverse proxy's 502 page. */
export function rejectedWithoutEnvelope(status: number): RequestError {
  const code = status >= FIRST_SERVER_ERROR ? "SERVICE_UNAVAILABLE" : "INTERNAL_ERROR";
  return rejected(status, { code, message: `The server answered with status ${status}`, fieldErrors: {}, requestId: "" });
}

export function undelivered(cause?: Error): RequestError {
  return localError("undelivered", NO_STATUS, "SERVICE_UNAVAILABLE", cause);
}

export function offline(): RequestError {
  return localError("offline", NO_STATUS, "SERVICE_UNAVAILABLE");
}

export function unreadable(status: number, cause?: Error): RequestError {
  return localError("unreadable", status, "INTERNAL_ERROR", cause);
}

export function cancelled(): RequestError {
  return localError("cancelled", NO_STATUS, "SERVICE_UNAVAILABLE");
}

/** The input failed its schema, or a value cannot stand in the path. Reads like the API's own validation error. */
export function invalid(cause: Error): RequestError {
  const fieldErrors = cause instanceof z.ZodError ? toFieldErrors(cause) : {};
  const status = ERROR_STATUS.VALIDATION_FAILED;

  return new RequestError(
    "invalid",
    status,
    { code: "VALIDATION_FAILED", message: MESSAGES.invalid, fieldErrors, requestId: "" },
    { cause },
  );
}

/** JavaScript can throw anything; an error's `cause` should be an error. */
export function toError<TThrown>(thrown: TThrown): Error {
  return thrown instanceof Error ? thrown : new Error(String(thrown));
}

/** Gives any thrown error the one type callers handle. Anything else than a `RequestError` is a mistake in our own code. */
export function toRequestError<TThrown>(thrown: TThrown): RequestError {
  return thrown instanceof RequestError ? thrown : unreadable(NO_STATUS, toError(thrown));
}
