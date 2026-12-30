import type { Type } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { Test, type TestingModuleBuilder } from "@nestjs/testing";
import { ErrorEnvelopeSchema, type ApiError, type JsonValue } from "@repo/contracts";
import { z } from "zod";

import { AppModule } from "../../src/app.module.js";
import { APP_OPTIONS, configureApp } from "../../src/configure-app.js";

export interface TestApp {
  readonly app: NestExpressApplication;
  readonly origin: string;
}

/** Leaves the application's providers as they are. */
const asItIs = (module: TestingModuleBuilder): TestingModuleBuilder => module;

/**
 * Starts the whole application on a free port, with extra controllers for what the real ones cannot show. `prepare` may
 * replace providers, such as an adapter holding data that the API could not have stored itself.
 */
export async function startApp(
  controllers: Type[] = [],
  prepare: (module: TestingModuleBuilder) => TestingModuleBuilder = asItIs,
): Promise<TestApp> {
  const testing = await prepare(Test.createTestingModule({ imports: [AppModule], controllers })).compile();
  const app = testing.createNestApplication<NestExpressApplication>({ ...APP_OPTIONS, logger: false });
  configureApp(app);
  // On the address the tests call: a port picked for every address can be one another program already holds on this one.
  await app.listen(0, "127.0.0.1");

  const { port } = z.object({ port: z.number() }).parse(app.getHttpServer().address());
  return { app, origin: `http://127.0.0.1:${port}` };
}

export interface Reply {
  readonly status: number;
  readonly headers: Headers;
  readonly json: JsonValue;
}

/** Sends a request with an optional JSON body and reads the JSON of the response. */
export async function send(url: string, method: string, body?: JsonValue, headers: Record<string, string> = {}): Promise<Reply> {
  const response = await fetch(url, {
    method,
    headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

  return { status: response.status, headers: response.headers, json: z.json().parse(await response.json()) };
}

/** Reads a failed response, and fails the test when it is not the contract's error envelope. */
export function errorOf({ json }: Pick<Reply, "json">): ApiError {
  return ErrorEnvelopeSchema.parse(json).error;
}
