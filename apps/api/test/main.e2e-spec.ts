import { createServer } from "node:net";

import type { INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { contract, parseOutput } from "@repo/contracts";
import { ADMIN_KEY_HEADER } from "@repo/contracts/admin";
import { z } from "zod";

/** Asks the system for a port that is free now; `PORT` must be positive, so 0 cannot be passed on. */
const freePort = async (): Promise<number> => {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const { port } = z.object({ port: z.number() }).parse(server.address());
  await new Promise((resolve) => server.close(resolve));
  return port;
};

const OperationSchema = z.object({
  parameters: z.array(z.object({ name: z.string(), in: z.string(), required: z.boolean() })).default([]),
  requestBody: z.object({ content: z.record(z.string(), z.object({ schema: z.json() })) }).optional(),
  responses: z.record(z.string(), z.object({ content: z.record(z.string(), z.object({ schema: z.json() })) })),
});
const DocumentSchema = z.object({ openapi: z.string(), paths: z.record(z.string(), z.record(z.string(), OperationSchema)) });

describe("bootstrap", () => {
  const apps: INestApplication[] = [];
  let origin: string;

  beforeAll(async () => {
    const port = await freePort();
    origin = `http://localhost:${port}`;
    vi.stubEnv("PORT", String(port));
    vi.stubEnv("CORS_ORIGINS", "http://web.test");

    // `main.ts` keeps its application to itself; holding on to it lets the test close it.
    const create = NestFactory.create.bind(NestFactory);
    vi.spyOn(NestFactory, "create").mockImplementation(async (module) => {
      const app = await create(module, { bodyParser: false, logger: false });
      apps.push(app);
      return app;
    });

    await import("../src/main.js");
  });

  afterAll(async () => {
    await Promise.all(apps.map((app) => app.close()));
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("listens on the configured port", async () => {
    const response = await fetch(`${origin}/health`);

    expect(parseOutput(contract.health.check, await response.json()).status).toBe("ok");
  });

  it("allows the configured origins only", async () => {
    const allowed = await fetch(`${origin}/health`, { headers: { origin: "http://web.test" } });
    const other = await fetch(`${origin}/health`, { headers: { origin: "http://other.test" } });

    expect(allowed.headers.get("access-control-allow-origin")).toBe("http://web.test");
    expect(other.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("documents every endpoint from its contract, QUERY included", async () => {
    const { openapi, paths } = DocumentSchema.parse(await (await fetch(`${origin}/docs-json`)).json());
    const search = paths["/todos/search"]?.query;
    const create = paths["/todos"]?.post;

    expect(openapi).toBe("3.2.0");
    expect(Object.entries(paths).flatMap(([path, methods]) => Object.keys(methods).map((method) => `${method} ${path}`))).toEqual(
      [
        "get /health",
        "post /batch",
        "get /todos/changes",
        "get /todos",
        "post /todos",
        "query /todos/search",
        "get /todos/{id}",
        "put /todos/{id}",
        "patch /todos/{id}",
        "delete /todos/{id}",
        "query /todos/grid",
        "query /todos/grid/facets",
        "query /todos/analytics",
        "query /todos/grid/export",
        "post /todos/grid/update",
        "post /todos/grid/remove",
        "get /admin/overview",
        "get /admin/activity",
        "get /admin/trash",
        "put /admin/trash/{id}/restore",
        "delete /admin/trash/{id}",
        "put /admin/todos/{id}/lock",
        "delete /admin/todos/{id}/lock",
        "put /admin/reset",
        "get /showcase-datasets/{id}",
        "query /showcase-datasets/{id}",
        "query /showcase-datasets/{id}/facets",
        "query /showcase-datasets/{id}/analytics",
        "query /showcase-datasets/{id}/import/preview",
        "query /showcase-datasets/{id}/workbook/{sheetId}",
        "patch /showcase-datasets/{id}/workbook/{sheetId}/cells",
        "query /showcase-datasets/{id}/export",
        "patch /showcase-datasets/{id}/rows/{rowId}",
        "delete /showcase-datasets/{id}/rows/{rowId}",
        "post /showcase-datasets/{id}/rows",
        "patch /showcase-datasets/{id}/rows",
        "post /showcase-datasets/{id}/rows/{rowId}/copy",
        "post /showcase-datasets/{id}/rows/{rowId}/restore",
        "post /showcase-datasets/{id}/rows/{rowId}/move",
        "post /showcase-datasets/{id}/visits/book",
        "post /showcase-datasets/{id}/visits/release",
        "post /showcase-datasets/{id}/jobs/advance",
        "post /showcase-datasets/{id}/jobs/{rowId}/retry",
      ],
    );
    expect(search?.parameters).toEqual([
      { name: "cursor", in: "query", required: false },
      { name: "limit", in: "query", required: false },
      { name: "page", in: "query", required: false },
      { name: "sort", in: "query", required: false },
      { name: "order", in: "query", required: false },
    ]);
    expect(search?.requestBody?.content).toMatchObject({
      "application/json": { schema: { properties: { text: { type: "string" } } } },
    });
    expect(create?.parameters).toEqual([{ name: "idempotency-key", in: "header", required: false }]);
    // The envelope, not only what is in it.
    expect(create?.responses).toMatchObject({
      201: { content: { "application/json": { schema: { required: ["success", "data", "meta"] } } } },
      default: { content: { "application/json": { schema: { required: ["success", "error"] } } } },
    });
    expect(paths["/admin/overview"]?.get?.parameters).toEqual([{ name: ADMIN_KEY_HEADER, in: "header", required: false }]);
    expect(paths["/todos/{id}"]?.get?.parameters).toEqual([{ name: "id", in: "path", required: true }]);
    expect(Object.keys(paths["/todos/grid/export"]?.query?.responses["200"]?.content ?? {})).toEqual(["text/csv"]);
  });
});
