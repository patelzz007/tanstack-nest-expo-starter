import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { CqrsModule } from "@nestjs/cqrs";

import { TodosModule } from "./contexts/todos/todos.module.js";
import { validateEnv } from "./platform/config/env.js";
import { HealthController } from "./platform/health/health.controller.js";
import { PlatformModule } from "./platform/platform.module.js";

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }), CqrsModule.forRoot(), PlatformModule, TodosModule],
  controllers: [HealthController],
})
export class AppModule {}
