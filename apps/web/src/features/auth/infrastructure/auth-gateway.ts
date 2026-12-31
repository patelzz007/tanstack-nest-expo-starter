// The composition root of the auth feature: the one place that chooses its adapters. Until #41 wires in the API's
// client, that is the local gateway of @repo/auth: whoever types an email address and a password is signed in as that
// address, and the session lives in this app's own cookie, which the server reads for each request (ADR-0029). #41
// replaces this file's body; nothing that calls `startAuthGateway` changes.
import { type AuthGateway, createLocalAuthGateway } from "@repo/auth";
import { createCookieSessionStore } from "@repo/auth/web/cookie-session-store";
import { RoleSchema } from "@repo/contracts";

/**
 * The cookie that holds the session. Admin uses another name: cookies are shared by every port of a host, so two apps
 * on localhost would otherwise sign each other in.
 */
export const SESSION_COOKIE = "web_session";

/**
 * The session cookie of the request being rendered, already decoded. The server's request helpers are loaded only here,
 * on the server, as `lib/api-client.ts` keeps the API's address: the build drops the branch that calls this from the
 * browser's code.
 */
async function readRequestCookie(): Promise<string | undefined> {
  const { getCookie } = await import("@tanstack/react-start/server");
  return getCookie(SESSION_COOKIE);
}

/**
 * Builds the gateway of one server render or one browser tab. On the server it reads the request's cookie and never
 * writes it; in the browser it reads and writes `document.cookie`.
 */
export function startAuthGateway(): AuthGateway {
  const sessionStore = import.meta.env.SSR
    ? createCookieSessionStore({ name: SESSION_COOKIE, readServerCookie: readRequestCookie })
    : createCookieSessionStore({ name: SESSION_COOKIE });

  return createLocalAuthGateway({ sessionStore, role: RoleSchema.enum.user });
}
