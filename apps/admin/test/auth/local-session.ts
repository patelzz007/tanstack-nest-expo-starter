// The session cookies the admin app as it ships accepts: the local gateway's record for an address, made as its
// sign-in page makes it, for a request to the built server or the browser that takes its page over.
import { createLocalAuthGateway } from "@repo/auth";
import { createMemorySessionStore } from "@repo/auth/testing";
import { RoleSchema } from "@repo/contracts";

import { SESSION_COOKIE } from "../../src/features/auth/infrastructure/auth-gateway";

/**
 * Who a request is from: an admin, as everyone the admin app signs in is, or an account without the admin role, as only
 * a cookie made elsewhere (the web app's gateway, or a hand-edited one) can be. The no-access page is for the second.
 */
export type LocalAccount = "admin" | "user";

/** The address of each account; any other would do. */
export const LOCAL_EMAILS = { admin: "sam.lee@example.com", user: "kim.park@example.com" } satisfies Record<LocalAccount, string>;

/** `name=value` of the admin app's session cookie once `account` has signed in with any password. */
export async function localSessionCookie(account: LocalAccount): Promise<string> {
  const store = createMemorySessionStore();
  const [role, email] =
    account === "admin" ? [RoleSchema.enum.admin, LOCAL_EMAILS.admin] : [RoleSchema.enum.user, LOCAL_EMAILS.user];
  await createLocalAuthGateway({ sessionStore: store, role }).signIn({ email, password: "Anything-typed-1" });
  const value = await store.read();
  if (value === null) throw new Error(`${account} did not sign in`);

  return `${SESSION_COOKIE}=${encodeURIComponent(value)}`;
}
