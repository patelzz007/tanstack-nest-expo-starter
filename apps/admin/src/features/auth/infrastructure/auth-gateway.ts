// The composition root of the auth feature: the one place that chooses the adapter behind the gateway. Until the API
// has auth endpoints (#41), it is the mock, keeping its session in a cookie of this app.
import type { AuthGateway } from "@repo/auth";
import { createMockAuthGateway } from "@repo/auth/mock";
import { createCookieSessionStore } from "@repo/auth/web/cookie-session-store";

/** The cookie of the admin app's session. It differs from the web app's, since every port of localhost shares cookies. */
export const SESSION_COOKIE = "admin_mock_session";
/** How long a command takes in the browser, so that its pending state can be seen as it will be with a real server. */
export const BROWSER_LATENCY_MS = 400;

/** The session cookie of the request being rendered. Imported here, so that the server's code stays out of the browser. */
async function requestCookie(): Promise<string | undefined> {
  const { getCookie } = await import("@tanstack/react-start/server");
  return getCookie(SESSION_COOKIE);
}

/**
 * Builds the gateway of one server render or one browser tab. On the server the session is read from the request and
 * nothing waits; in the browser it is read from `document.cookie`, and commands take as long as a request would.
 */
export function startAuthGateway(): AuthGateway {
  const sessionStore = createCookieSessionStore(
    import.meta.env.SSR ? { name: SESSION_COOKIE, readServerCookie: requestCookie } : { name: SESSION_COOKIE },
  );

  return createMockAuthGateway({ sessionStore, latencyMs: import.meta.env.SSR ? 0 : BROWSER_LATENCY_MS });
}
