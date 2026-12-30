// What the auth screens read from their address. A link anyone can write opens these screens (mobile://auth/login), so
// every value is checked, and one that does not fit is dropped rather than shown or followed: the screen then opens as
// if it had not been given. Messages never come from the address; a screen builds its copy from what it checked.
import { AuthTokenSchema, EmailSchema, NameSchema } from "@repo/contracts";
import { z } from "zod";

/**
 * Every auth screen's `returnTo`: the page to go back to once signed in. It is kept as written here and checked when it
 * is followed (`returnToOrHome`), so that an unsafe one leads home.
 */
export const AuthParamsSchema = z.object({
  returnTo: z.string().optional().catch(undefined),
});

/** A screen opened from an emailed link: `token` is the link's. */
export const LinkParamsSchema = AuthParamsSchema.extend({
  token: AuthTokenSchema.optional().catch(undefined),
});

/** A screen about an address: the one an email went to, or the one to start a form with. */
export const EmailParamsSchema = AuthParamsSchema.extend({
  email: EmailSchema.optional().catch(undefined),
});

/**
 * The verify-email screen: an emailed link's `token`, or the address a link went to. `from=register` when registering
 * sent it, which changes what the screen says; `name` is the one typed there, for the demo's link.
 */
export const VerifyEmailParamsSchema = EmailParamsSchema.extend({
  token: AuthTokenSchema.optional().catch(undefined),
  name: NameSchema.optional().catch(undefined),
  from: z.enum(["register"]).optional().catch(undefined),
});

/** The magic-link screen: an emailed link's `token`, or the address a link went to. */
export const MagicLinkParamsSchema = EmailParamsSchema.extend({
  token: AuthTokenSchema.optional().catch(undefined),
});

export type AuthParams = z.infer<typeof AuthParamsSchema>;
export type LinkParams = z.infer<typeof LinkParamsSchema>;
export type EmailParams = z.infer<typeof EmailParamsSchema>;
