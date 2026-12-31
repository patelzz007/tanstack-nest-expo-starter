import { ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";

import { AppModule } from "./app.module.js";
import type { Env } from "./platform/config/env.js";
import { APP_OPTIONS, configureApp } from "./configure-app.js";

/** Starts the API on the configured port. */
async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, APP_OPTIONS);
  configureApp(app);

  await app.listen(app.get<ConfigService<Env, true>>(ConfigService).get("PORT", { infer: true }));
}
await bootstrap();
