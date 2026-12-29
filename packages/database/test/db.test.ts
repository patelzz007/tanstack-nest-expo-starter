import { afterEach, describe, expect, it, vi } from "vite-plus/test";

// Keeps a developer's own `.env` from deciding what these tests see.
vi.mock("dotenv/config", () => ({}));

/** Loads the module afresh, so that each test reads the environment it set. */
const load = async (url: string | undefined): Promise<typeof import("../src/prisma/db.js")> => {
  vi.stubEnv("DATABASE_URL", url);
  vi.resetModules();
  return import("../src/prisma/db.js");
};

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("db", () => {
  it("loads without a connection string and reports the missing binding on connect", async () => {
    const { db } = await load(undefined);

    await expect(db.connect()).rejects.toMatchObject({ code: "RUNTIME.BINDING_MISSING" });
  });

  it("builds a lazy client over the emitted contract", async () => {
    const { contract, db } = await load("postgresql://user:password@localhost:5432/unused");

    expect(contract.target).toBe("postgres");
    expect(db.orm).toBeDefined();
    await db.close();
  });
});
