import { Global, Module } from "@nestjs/common";
import { APP_FILTER } from "@nestjs/core";

import { BatchController } from "./batch/batch.controller.js";
import { BatchDispatcher } from "./batch/batch.dispatcher.js";
import { Clock } from "./clock.js";
import { ApiExceptionFilter } from "./errors/api-exception.filter.js";
import { IdempotencyStore } from "./idempotency/idempotency.store.js";

/** What every feature relies on without importing it: error responses, idempotency, the clock and batching. */
@Global()
@Module({
  controllers: [BatchController],
  providers: [BatchDispatcher, Clock, IdempotencyStore, { provide: APP_FILTER, useClass: ApiExceptionFilter }],
  exports: [Clock, IdempotencyStore],
})
export class PlatformModule {}
