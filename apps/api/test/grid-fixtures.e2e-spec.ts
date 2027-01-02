import { GENERATED_RECORD_COUNT, type GridQuery, gridContract, parseOutput } from "@repo/contracts";
import { z } from "zod";

import { errorOf, send, type TestApp } from "./support/test-app.js";

const { generatedRecords } = gridContract;

/** The first page of 100 records, newest first. */
const QUERY: GridQuery = {
  sorting: [{ field: "createdAt", direction: "desc", nulls: "last" }],
  filter: null,
  search: "",
  pagination: { kind: "cursor", cursor: null, pageSize: 100 },
  grouping: [],
};

describe("the generated records of the grid (e2e)", () => {
  let server: TestApp | undefined;

  /** Starts the API with this environment. It is imported anew, because it reads the environment when it is. */
  const start = async (env: Record<string, string>): Promise<TestApp> => {
    for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
    vi.resetModules();
    const { startApp } = await import("./support/test-app.js");
    server = await startApp();
    return server;
  };

  /** Asks for a page of records. */
  const ask = ({ origin }: TestApp, query: GridQuery): ReturnType<typeof send> =>
    send(`${origin}/grid-fixtures/records`, "QUERY", z.json().parse(JSON.parse(JSON.stringify(query))));

  afterEach(async () => {
    vi.unstubAllEnvs();
    await server?.app.close();
    server = undefined;
  });

  it("does not exist unless GRID_FIXTURES_ENABLED is on, and is not documented then", async () => {
    const app = await start({});
    const reply = await ask(app, QUERY);
    const docs = z.object({ paths: z.record(z.string(), z.json()) }).parse((await send(`${app.origin}/docs-json`, "GET")).json);

    expect(reply.status).toBe(404);
    expect(errorOf(reply).code).toBe("NOT_FOUND");
    expect(Object.keys(docs.paths)).not.toContain("/grid-fixtures/records");
  });

  it("pages through a million records from cursor to cursor when it is on, and documents them", async () => {
    const app = await start({ GRID_FIXTURES_ENABLED: "true" });
    const first = parseOutput(generatedRecords.page, (await ask(app, QUERY)).json);
    const second = parseOutput(
      generatedRecords.page,
      (await ask(app, { ...QUERY, pagination: { kind: "cursor", cursor: first.nextCursor, pageSize: 100 } })).json,
    );
    const docs = z.object({ paths: z.record(z.string(), z.json()) }).parse((await send(`${app.origin}/docs-json`, "GET")).json);

    expect(first.total).toBe(GENERATED_RECORD_COUNT);
    expect(first.rows.at(0)?.id).toBe("GR-1000000");
    expect(second.rows.at(0)?.id).toBe("GR-0999900");
    expect(Object.keys(docs.paths)).toContain("/grid-fixtures/records");
  });

  it("refuses a field outside the allow-list, like every grid endpoint", async () => {
    const app = await start({ GRID_FIXTURES_ENABLED: "true" });
    const reply = await ask(app, { ...QUERY, sorting: [{ field: "__proto__", direction: "asc", nulls: "last" }] });

    expect(reply.status).toBe(400);
  });

  it("never starts with it on in production", async () => {
    await expect(start({ NODE_ENV: "production", GRID_FIXTURES_ENABLED: "true" })).rejects.toThrow("cannot be on in production");
  });
});
