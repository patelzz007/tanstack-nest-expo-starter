// The composition root of the auth feature: the one place that chooses the adapter behind the gateway. Until #41 wires
// in the API's client, that is the local gateway of @repo/auth: whoever types an email address and a password is
// signed in as that address, as an admin, and the session lives in this app's own cookie, which the server reads for
// each request (ADR-0029). #41 replaces this file's body; nothing that calls `startAuthGateway` changes.
import { type AuthGateway, createLocalAuthGateway } from "@repo/auth";
import { createCookieSessionStore } from "@repo/auth/web/cookie-session-store";
import { RoleSchema } from "@repo/contracts";

/** The cookie of the admin app's session. It differs from the web app's, since every port of localhost shares cookies. */
export const SESSION_COOKIE = "admin_session";

/** The session cookie of the request being rendered. Imported here, so that the server's code stays out of the browser. */
async function requestCookie(): Promise<string | undefined> {
  const { getCookie } = await import("@tanstack/react-start/server");
  return getCookie(SESSION_COOKIE);
}

/**
 * Builds the gateway of one server render or one browser tab. On the server the session is read from the request and
 * never written; in the browser it is read from and written to `document.cookie`. Every account it signs in is an
 * admin: anyone who can open the admin app may use it, as ADR-0017 already let anyone reach its API.
 */
export function startAuthGateway(): AuthGateway {
  const sessionStore = createCookieSessionStore(
    import.meta.env.SSR ? { name: SESSION_COOKIE, readServerCookie: requestCookie } : { name: SESSION_COOKIE },
  );

  return createLocalAuthGateway({ sessionStore, role: RoleSchema.enum.admin });
}
