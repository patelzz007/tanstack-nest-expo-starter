import { AdminKeySchema } from "@repo/contracts/admin";
import { z } from "zod";

const envSchema = z.object({
  // Production unless something says otherwise, because development leaves the admin endpoints open.
  NODE_ENV: z.enum(["development", "production", "test"]).default("production"),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGINS: z
    .string()
    .default("http://localhost:3000,http://localhost:3001")
    .transform((value) => value.split(",").map((origin) => origin.trim())),
  /** Opens the admin endpoints. Empty when there is none, which closes them in production. */
  ADMIN_API_KEY: AdminKeySchema.default(""),
});

export type Env = z.infer<typeof envSchema>;

/** Parses the environment once at start-up, so that a bad value stops the application there. */
export const validateEnv = (config: NodeJS.ProcessEnv): Env => envSchema.parse(config);
