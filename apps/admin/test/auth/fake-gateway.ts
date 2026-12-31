// The tests' composition root for auth. The app wires the local gateway, which signs in whatever is typed; the tests
// wire the fake of @repo/auth's tests instead, over a cookie of their own, so that every page and step can be reached.
// `test/setup-auth.ts` puts it in place of the app's `startAuthGateway`.
import type { AuthGateway } from "@repo/auth";
import { createFakeAuthGateway } from "@repo/auth/testing";
import { createCookieSessionStore } from "@repo/auth/web/cookie-session-store";

/** The cookie that holds a test's session. */
export const TEST_SESSION_COOKIE = "admin_test_session";

/** The fake gateway of one test's router, in the browser: it reads and writes `document.cookie`, and answers at once. */
export function startFakeAuthGateway(): AuthGateway {
  return createFakeAuthGateway({ sessionStore: createCookieSessionStore({ name: TEST_SESSION_COOKIE }) });
}
