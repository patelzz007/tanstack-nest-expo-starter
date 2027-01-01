import { Module } from "@nestjs/common";
import { ConditionalModule, ConfigModule } from "@nestjs/config";
import { CqrsModule } from "@nestjs/cqrs";

import { GridFixturesModule } from "./contexts/grid-fixtures/grid-fixtures.module.js";
import { ShowcaseDatasetsModule } from "./contexts/showcase-datasets/showcase-datasets.module.js";
import { TodosModule } from "./contexts/todos/todos.module.js";
import { gridFixturesEnabled, validateEnv } from "./platform/config/env.js";
import { HealthController } from "./platform/health/health.controller.js";
import { PlatformModule } from "./platform/platform.module.js";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    CqrsModule.forRoot(),
    PlatformModule,
    TodosModule,
    ShowcaseDatasetsModule,
    ConditionalModule.registerWhen(GridFixturesModule, gridFixturesEnabled, { debug: false }),
  ],
  controllers: [HealthController],
})
export class AppModule {}
