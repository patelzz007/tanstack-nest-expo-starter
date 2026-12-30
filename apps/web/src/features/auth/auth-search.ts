import { AuthTokenSchema, EmailSchema, ReturnToSchema } from "@repo/contracts";
import { z } from "zod";

/**
 * The search of every `/auth/*` page: `returnTo` is the page to go back to after signing in, as in
 * `/auth/login?returnTo=%2Ftodos`. One that is not a safe path on this site is dropped, so a forged link still opens the
 * page and leads home afterwards.
 */
export const AuthSearchSchema = z.object({ returnTo: ReturnToSchema.optional().catch(undefined) });
export type AuthSearch = z.infer<typeof AuthSearchSchema>;

/**
 * The search of a page an emailed link leads to: `token` when the link is opened, `email` while the email is on its
 * way. A value that cannot be one is dropped, and the page says what it can without it.
 */
export const EmailLinkSearchSchema = z.object({
  email: EmailSchema.optional().catch(undefined),
  token: AuthTokenSchema.optional().catch(undefined),
});

/** The search of a page that needs only a token, such as the reset-password link. */
/** The search of the two-factor page: the challenge of the sign-in it finishes. */
export const ChallengeSearchSchema = z.object({ challenge: AuthTokenSchema.optional().catch(undefined) });

export const TokenSearchSchema = z.object({ token: AuthTokenSchema.optional().catch(undefined) });
