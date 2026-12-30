import { Controller, Get, HttpException, Res } from "@nestjs/common";
import { contract, defineHttp, item, parseOutput, TodoSchema, type Todo } from "@repo/contracts";
import type { Response } from "express";
import { z } from "zod";

import { HttpHandler } from "../src/platform/contract/http-handler.decorator.js";
import { errorOf, send, startApp, type TestApp } from "./support/test-app.js";

const SECRET = "postgres://admin:hunter2@db";

const wrongOutput = defineHttp({ method: "GET", path: "/fixtures/wrong", input: {}, output: item(TodoSchema), queueable: false });
const extraOutput = defineHttp({
  method: "GET",
  path: "/fixtures/extra",
  input: {},
  output: item(z.object({ shown: z.string() })),
  queueable: false,
});
const brokenSchema = defineHttp({
  method: "GET",
  path: "/fixtures/broken",
  input: {
    query: z.object({}).refine((): boolean => {
      throw new TypeError(SECRET);
    }),
  },
  output: item(TodoSchema),
  queueable: false,
});

@Controller()
class FailingController {
  /** Fails like a library would. */
  @Get("/fixtures/crash")
  public crash(): void {
    throw new Error(SECRET);
  }

  /** Fails with a status that has no error code of its own. */
  @Get("/fixtures/teapot")
  public teapot(): void {
    throw new HttpException(SECRET, 418);
  }

  /** Fails with a server status that has no error code of its own. */
  @Get("/fixtures/gateway")
  public gateway(): void {
    throw new HttpException(SECRET, 502);
  }

  /** Fails after part of the response has gone out. */
  @Get("/fixtures/half")
  public half(@Res() response: Response): void {
    response.write("half");
    throw new Error(SECRET);
  }

  /** Returns a value that has the right type but breaks the contract. */
  @HttpHandler(wrongOutput)
  public wrong(): Todo {
    return { id: SECRET, title: "", done: false, createdAt: 0, updatedAt: 0 };
  }

  /** Returns more than the contract names. */
  @HttpHandler(extraOutput)
  public extra(): { shown: string; hidden: string } {
    return { shown: "yes", hidden: SECRET };
  }

  /** Has a schema that throws. */
  @HttpHandler(brokenSchema)
  public broken(): Promise<Todo> {
    return Promise.reject(new Error("The schema throws before this runs"));
  }
}

describe("errors (e2e)", () => {
  let server: TestApp;

  beforeAll(async () => {
    server = await startApp([FailingController]);
  });

  afterAll(async () => {
    await server.app.close();
  });

  it("answers health on the success envelope", async () => {
    const reply = await send(`${server.origin}/health`, "GET");

    expect(parseOutput(contract.health.check, reply.json).status).toBe("ok");
    expect(reply.headers.get("x-powered-by")).toBeNull();
  });

  it("uses the envelope for unknown routes, without repeating the path", async () => {
    const reply = await send(`${server.origin}/nope/${"x".repeat(20)}`, "GET");

    expect(reply.status).toBe(404);
    expect(errorOf(reply)).toMatchObject({ code: "NOT_FOUND", message: "Not found", fieldErrors: {} });
  });

  it("gives every failure an ID of its own", async () => {
    const replies = await Promise.all([1, 2].map(() => send(`${server.origin}/nope`, "GET")));

    expect(new Set(replies.map((reply) => errorOf(reply).requestId)).size).toBe(2);
  });

  it("names the fields that are wrong", async () => {
    const reply = await send(`${server.origin}/todos`, "POST", { title: "", extra: 1 });

    expect(errorOf(reply)).toMatchObject({ code: "VALIDATION_FAILED", fieldErrors: { "body.title": ["Enter a title"] } });
  });

  it.each([
    { name: "broken JSON", type: "application/json", body: '{"title": hunter2', status: 400, code: "VALIDATION_FAILED" },
    { name: "a form", type: "application/x-www-form-urlencoded", body: "title=x", status: 415, code: "UNSUPPORTED_MEDIA_TYPE" },
    { name: "plain text", type: "text/plain", body: '{"title":"x"}', status: 415, code: "UNSUPPORTED_MEDIA_TYPE" },
    { name: "a huge body", type: "application/json", body: `"${"x".repeat(200_000)}"`, status: 413, code: "PAYLOAD_TOO_LARGE" },
  ])("refuses $name", async ({ type, body, status, code }) => {
    const response = await fetch(`${server.origin}/todos`, { method: "POST", headers: { "content-type": type }, body });
    const error = errorOf({ json: z.json().parse(await response.json()) });

    expect(response.status).toBe(status);
    expect(error.code).toBe(code);
    expect(error.message).not.toContain("hunter2");
  });

  it("treats a missing body as an invalid one", async () => {
    const reply = await send(`${server.origin}/todos`, "POST");

    expect(reply.status).toBe(400);
    expect(Object.keys(errorOf(reply).fieldErrors)).toEqual(["body"]);
  });

  it.each([
    { path: "crash", status: 500, code: "INTERNAL_ERROR" },
    { path: "teapot", status: 400, code: "VALIDATION_FAILED" },
    { path: "gateway", status: 500, code: "INTERNAL_ERROR" },
    { path: "wrong", status: 500, code: "INTERNAL_ERROR" },
    { path: "broken", status: 500, code: "INTERNAL_ERROR" },
  ])("leaks nothing from $path", async ({ path, status, code }) => {
    const reply = await send(`${server.origin}/fixtures/${path}`, "GET");

    expect(reply.status).toBe(status);
    expect(errorOf(reply).code).toBe(code);
    expect(JSON.stringify(reply.json)).not.toContain(SECRET);
  });

  it("drops fields the contract does not name", async () => {
    expect((await send(`${server.origin}/fixtures/extra`, "GET")).json).toEqual({
      success: true,
      data: { shown: "yes" },
      meta: {},
    });
  });

  it("closes the connection when it fails half-way through a response", async () => {
    const response = await fetch(`${server.origin}/fixtures/half`);

    await expect(response.text()).rejects.toThrow("terminated");
  });

  it("lets the web origins send QUERY and the idempotency key, and no other origin", async () => {
    const preflight = (origin: string): Promise<globalThis.Response> =>
      fetch(`${server.origin}/todos/search`, {
        method: "OPTIONS",
        headers: { origin, "access-control-request-method": "QUERY", "access-control-request-headers": "idempotency-key" },
      });
    const allowed = await preflight("http://localhost:3000");

    expect(allowed.headers.get("access-control-allow-origin")).toBe("http://localhost:3000");
    expect(allowed.headers.get("access-control-allow-methods")).toContain("QUERY");
    expect(allowed.headers.get("access-control-allow-headers")).toContain("idempotency-key");
    expect((await preflight("http://evil.test")).headers.get("access-control-allow-origin")).toBeNull();
  });
});
