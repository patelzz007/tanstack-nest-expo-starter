import type { NestApplicationOptions } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { HttpMethodSchema, IDEMPOTENCY_KEY_HEADER } from "@repo/contracts";

import type { Env } from "./platform/config/env.js";
import { setUpApiDocs } from "./platform/api-docs.js";

/** The largest JSON body. A full batch of the longest todos is far below it. */
const JSON_BODY_LIMIT = "100kb";
const PREFLIGHT_MAX_AGE_SECONDS = 600;

/** Turns Nest's own body parsers off, because they also accept HTML forms. `configureApp` adds the one for JSON. */
export const APP_OPTIONS: NestApplicationOptions = { bodyParser: false };

/** Sets up everything outside the modules. Tests use it too, so that they run the same application as production. */
export function configureApp(app: NestExpressApplication): void {
  const config = app.get<ConfigService<Env, true>>(ConfigService);

  app.disable("x-powered-by");
  // Before the body parser, so that a browser may also read the error about a bad body.
  app.enableCors({
    origin: config.get("CORS_ORIGINS", { infer: true }),
    methods: HttpMethodSchema.options,
    allowedHeaders: ["content-type", "authorization", IDEMPOTENCY_KEY_HEADER],
    maxAge: PREFLIGHT_MAX_AGE_SECONDS,
  });
  app.useBodyParser("json", { limit: JSON_BODY_LIMIT });
  app.enableShutdownHooks();
  setUpApiDocs(app);
}
