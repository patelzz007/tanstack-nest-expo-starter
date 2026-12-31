import { AuthTokenSchema, EmailSchema, ReturnToSchema } from "@repo/contracts";
import { z } from "zod";

/**
 * The search of an auth page: the page to go back to afterwards. An unsafe value, such as another site's address, is
 * dropped as the address is read, so no screen ever holds one.
 */
export const AuthSearchSchema = z.object({ returnTo: ReturnToSchema.optional().catch(undefined) });

/** What an auth page reads from its address. */
export type AuthSearch = z.infer<typeof AuthSearchSchema>;

/** The two-factor page's search: the challenge the password step gave, which the code is checked against. */
export const ChallengeSearchSchema = AuthSearchSchema.extend({ challenge: AuthTokenSchema.optional().catch(undefined) });

/** The search of a page an emailed link opens: the link's token. */
export const TokenSearchSchema = AuthSearchSchema.extend({ token: AuthTokenSchema.optional().catch(undefined) });

/** The magic-link page's search: the token of the link it opens, or the address a link was sent to. */
export const MagicLinkSearchSchema = TokenSearchSchema.extend({ email: EmailSchema.optional().catch(undefined) });

/** The forgot-password page's search: the address a reset link was just sent to, once one was. */
export const ForgotPasswordSearchSchema = AuthSearchSchema.extend({ email: EmailSchema.optional().catch(undefined) });
