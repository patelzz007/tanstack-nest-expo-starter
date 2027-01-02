import { AdminKeySchema } from "@repo/contracts/admin";
import { z } from "zod";

/** Why the generated records can never be served by a production API. */
export const GRID_FIXTURES_IN_PRODUCTION =
  "GRID_FIXTURES_ENABLED serves generated test data, so it cannot be on in production. Set NODE_ENV to development or test";

const envSchema = z
  .object({
    // Production unless something says otherwise, because development leaves the admin endpoints open.
    NODE_ENV: z.enum(["development", "production", "test"]).default("production"),
    PORT: z.coerce.number().int().positive().default(4000),
    CORS_ORIGINS: z
      .string()
      .default("http://localhost:3000,http://localhost:3001")
      .transform((value) => value.split(",").map((origin) => origin.trim())),
    /** Opens the admin endpoints. Empty when there is none, which closes them in production. */
    ADMIN_API_KEY: AdminKeySchema.default(""),
    /** Serves the generated records of the million-row grid test (#51). Off unless set to `true`; never in production. */
    GRID_FIXTURES_ENABLED: z.stringbool().default(false),
  })
  .refine(({ NODE_ENV, GRID_FIXTURES_ENABLED }): boolean => !(GRID_FIXTURES_ENABLED && NODE_ENV === "production"), {
    path: ["GRID_FIXTURES_ENABLED"],
    error: GRID_FIXTURES_IN_PRODUCTION,
  });

export type Env = z.infer<typeof envSchema>;

/** Parses the environment once at start-up, so that a bad value stops the application there. */
export const validateEnv = (config: NodeJS.ProcessEnv): Env => envSchema.parse(config);

/**
 * Whether the environment turns the grid's generated records on. An environment that is not valid turns nothing on:
 * the configuration reports it, and stops the application.
 */
export const gridFixturesEnabled = (config: NodeJS.ProcessEnv): boolean =>
  envSchema.safeParse(config).data?.GRID_FIXTURES_ENABLED ?? false;
