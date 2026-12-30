import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { CqrsModule } from "@nestjs/cqrs";

import { validateEnv } from "./config/env.js";
import { TodosModule } from "./contexts/todos/todos.module.js";
import { HealthController } from "./health/health.controller.js";
import { PlatformModule } from "./platform/platform.module.js";

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }), CqrsModule.forRoot(), PlatformModule, TodosModule],
  controllers: [HealthController],
})
export class AppModule {}
