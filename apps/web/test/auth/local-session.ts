// The session cookie the app as it ships accepts: the local gateway's record for an address, made as its sign-in page
// makes it, for a request to the built server or the browser that takes its page over.
import { createLocalAuthGateway } from "@repo/auth";
import { createMemorySessionStore } from "@repo/auth/testing";
import { RoleSchema } from "@repo/contracts";

import { SESSION_COOKIE } from "../../src/features/auth/infrastructure/auth-gateway";

/** The address the server-rendering tests sign in with; any other would do. */
export const LOCAL_EMAIL = "sam.lee@example.com";

/** `name=value` of the app's session cookie once `email` has signed in with any password. */
export async function localSessionCookie(email: string = LOCAL_EMAIL): Promise<string> {
  const store = createMemorySessionStore();
  await createLocalAuthGateway({ sessionStore: store, role: RoleSchema.enum.user }).signIn({
    email,
    password: "Anything-typed-1",
  });
  const value = await store.read();
  if (value === null) throw new Error(`${email} did not sign in`);

  return `${SESSION_COOKIE}=${encodeURIComponent(value)}`;
}
