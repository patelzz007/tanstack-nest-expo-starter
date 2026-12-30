// The composition root of the auth feature: the one place that chooses its adapters. Until the API has auth endpoints
// (#33, wired in #41), that is the mock gateway, which keeps its session record in a cookie of this app's own. #41
// replaces this file's body; nothing that calls `startAuthGateway` changes.
import type { AuthGateway } from "@repo/auth";
import { createMockAuthGateway } from "@repo/auth/mock";
import { createCookieSessionStore } from "@repo/auth/web/cookie-session-store";

/**
 * The cookie that holds the mock session. Admin uses another name: cookies are shared by every port of a host, so two
 * apps on localhost would otherwise sign each other in.
 */
export const SESSION_COOKIE = "web_mock_session";

/** How long each mock command takes in the browser, so that the screens' pending states can be seen. */
export const BROWSER_LATENCY_MS = 400;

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
 * Builds the gateway of one server render or one browser tab. On the server it reads the request's cookie and answers
 * at once; in the browser it reads and writes `document.cookie`, and each command takes `BROWSER_LATENCY_MS`.
 */
export function startAuthGateway(): AuthGateway {
  if (import.meta.env.SSR) {
    return createMockAuthGateway({
      sessionStore: createCookieSessionStore({ name: SESSION_COOKIE, readServerCookie: readRequestCookie }),
    });
  }

  return createMockAuthGateway({
    sessionStore: createCookieSessionStore({ name: SESSION_COOKIE }),
    latencyMs: BROWSER_LATENCY_MS,
  });
}
