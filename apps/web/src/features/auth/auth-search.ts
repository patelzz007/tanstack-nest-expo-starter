import { ReturnToSchema } from "@repo/contracts";
import { z } from "zod";

/**
 * The search of every `/auth/*` page: `returnTo` is the page to go back to after signing in, as in
 * `/auth/login?returnTo=%2Ftodos`. One that is not a safe path on this site is dropped, so a forged link still opens the
 * page and leads home afterwards.
 */
export const AuthSearchSchema = z.object({ returnTo: ReturnToSchema.optional().catch(undefined) });
export type AuthSearch = z.infer<typeof AuthSearchSchema>;
