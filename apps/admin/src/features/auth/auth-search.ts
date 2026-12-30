import { ReturnToSchema } from "@repo/contracts";
import { z } from "zod";

/**
 * The search of an auth page: the page to go back to afterwards. An unsafe value, such as another site's address, is
 * dropped as the address is read, so no screen ever holds one.
 */
export const AuthSearchSchema = z.object({ returnTo: ReturnToSchema.optional().catch(undefined) });

/** What an auth page reads from its address. */
export type AuthSearch = z.infer<typeof AuthSearchSchema>;
