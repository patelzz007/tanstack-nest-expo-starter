import { createHash } from "node:crypto";

import { type CallHandler, type ExecutionContext, Inject, Injectable, type NestInterceptor } from "@nestjs/common";
import { IDEMPOTENCY_KEY_HEADER, IdempotencyKeySchema, type JsonValue } from "@repo/contracts";
import { from, lastValueFrom, type Observable } from "rxjs";

import type { ApiRequest } from "../contract/http-request.js";
import { ApiException } from "../errors/api-exception.js";
import { IdempotencyStore } from "./idempotency.store.js";

/** Identifies what a request asks for, so that a key cannot be reused for something else. */
function fingerprintOf({ method, originalUrl, body, file }: ApiRequest): string {
  const hash = createHash("sha256").update(JSON.stringify([method, originalUrl, body, file?.originalname, file?.mimetype]));

  return (file === undefined ? hash : hash.update(file.buffer)).digest("hex");
}

/** Answers a repeated change with the first response. Requests without an `Idempotency-Key` header are not affected. */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor<JsonValue, JsonValue> {
  public constructor(@Inject(IdempotencyStore) private readonly store: IdempotencyStore) {}

  /** Runs the handler, or returns what it answered to the same key before. The status is the same, as the route is. */
  public intercept(context: ExecutionContext, next: CallHandler<JsonValue>): Observable<JsonValue> {
    const request = context.switchToHttp().getRequest<ApiRequest>();
    const header = request.get(IDEMPOTENCY_KEY_HEADER);
    if (header === undefined) return next.handle();

    const key = IdempotencyKeySchema.safeParse(header);
    if (!key.success) throw new ApiException("VALIDATION_FAILED", "The Idempotency-Key header must be a UUID");

    // Read as a promise, so that the change is finished and remembered even if the client hangs up in the meantime.
    return from(this.store.run(key.data, fingerprintOf(request), (): Promise<JsonValue> => lastValueFrom(next.handle())));
  }
}
