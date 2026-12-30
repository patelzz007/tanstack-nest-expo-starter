// The queries of the auth feature: what the routes read about the visitor. They change nothing.
import type { SessionReader } from "@repo/auth";
import type { Session } from "@repo/contracts";

/**
 * The session of the request being rendered, or of the browser tab, or `null` when nobody is signed in. The root route
 * reads it before every page, on the server and again in the browser, so that a guard decides the same in both.
 */
export async function readSession(reader: Pick<SessionReader, "getSession">): Promise<Session | null> {
  return reader.getSession();
}
