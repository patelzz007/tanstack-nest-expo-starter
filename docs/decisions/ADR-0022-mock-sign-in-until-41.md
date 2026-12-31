# ADR-0022: A mock gateway and a mock session cookie stand in for sign-in until #41

- **Status:** Superseded by [ADR-0026](ADR-0026-auth-screens-ui-only.md) (accepted 2026-12-31; superseded 2026-12-31,
  when the owner asked for the auth screens as UI only, with no mock data). Meant to be temporary:
  [#41](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/41) was to remove the mock.
- **Decided by:** Owner for the mock ("UI only: a mock stands in for the backend", #26). The stateless tokens, the
  cookie and the demo notice were proposed by the implementing agents in the plan and the review; the owner did not
  choose them separately.
- **Related:** [ADR-0017](ADR-0017-admin-key-until-sign-in.md), [ADR-0021](ADR-0021-shared-auth-package.md),
  [ADR-0024](ADR-0024-phone-session-and-biometric-unlock.md)
- **Source:** [#26](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/26),
  [#27](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/27), the
  [plan](../initiatives/auth-ui/IMPLEMENTATION-PLAN.md) (D4, D5 and review risk R1)

## Context

The screens need answers for every state: signed in, two-factor, an unverified email, a rate limit, an unreachable
server, expired links. The API's auth endpoints do not exist (#33). Web and admin render on the server, so the server
and the browser must agree on who is signed in, and a reload must lose nothing.

## Options

| Option                                                      | For                                                               | Against                                                        |
| ----------------------------------------------------------- | ----------------------------------------------------------------- | -------------------------------------------------------------- |
| **A stateless mock: its data in tokens and in the session** | A server render, a reload and a second tab all read the same data | Unsigned, so anyone can write a session or a link by hand      |
| A mock that keeps users in memory                           | Remembers a changed password                                      | Lost on reload; the server and the browser would disagree      |
| A fake HTTP server, or MSW                                  | Tests the transport too                                           | #41 replaces the transport anyway                              |
| An HTTP-only cookie set by a server function                | Closer to what #33 will do                                        | No server functions exist yet; harder route tests and coverage |

## Decision

- **The mock is one adapter of the gateway.** `createMockAuthGateway({ sessionStore, latencyMs })` from
  `@repo/auth/mock` implements `AuthGateway` with `mode: "mock"`. Commands wait 400 ms in the browser and on the phone,
  so pending states show, and 0 ms on the server and in tests.
- **It keeps no state of its own.** Every two-factor challenge and emailed link is a `mock.<base64url JSON>` token with
  its purpose, email and expiry (one hour). The session record (the session, and the passkeys an account page adds) is
  written to the `SessionStore`. Nothing is signed.
- **Fixed demo accounts give each state.** Every account uses the password `Correct-horse-battery-7`; the scenarios are
  listed in packages/auth (removed by [ADR-0026](ADR-0026-auth-screens-ui-only.md)). No real credentials are handled.
- **On web and admin the session is a cookie** of each app's own: `web_mock_session` and `admin_mock_session`, because
  cookies are shared by every port of a host. `Path=/`, `SameSite=Lax`, `Max-Age` 30 days, `Secure` on https. The
  browser reads and writes it through `document.cookie`; a server render reads it with `getCookie` and never writes. A
  value that does not parse counts as signed out. On the phone the session is in secure storage
  ([ADR-0024](ADR-0024-phone-session-and-biometric-unlock.md)).
- **A demo notice stays on screen.** While `mode` is `"mock"`, every auth page and every account page on web, admin and
  mobile shows "Demo sign-in: accounts are not real and no email is sent." It cannot be closed. Under the forms, a demo
  note lists the accounts and offers "Open the link" in place of an email. A gateway in `"live"` mode shows neither.
- **The build does not fail on the mock.** The demo deployment and the server-rendering tests use production builds.
- **Only a composition root chooses the mock.** `features/auth/infrastructure/auth-gateway.ts` on web and admin and
  `features/auth/infrastructure/auth-runtime.ts` on the phone; lint refuses `@repo/auth/mock` everywhere else in
  `apps/*/src` ([ADR-0021](ADR-0021-shared-auth-package.md)). Screens get the gateway the infrastructure built, through
  the application layer.

## What #41 replaces

- The body of `infrastructure/auth-gateway.ts` and `infrastructure/auth-runtime.ts`: the API client in place of the
  mock. Nothing that calls them changes.
- The readable mock cookie: an HTTP-only cookie that the API sets.
- The demo notice and notes, which disappear once `mode` is `"live"`, and the demo data in `infrastructure/demo-guide.ts`.
- **The admin proxy's key.** Admin's `/api` proxy adds the admin key ([ADR-0017](ADR-0017-admin-key-until-sign-in.md))
  to every request it forwards, signed in or not. This was so before the auth screens, and is ADR-0017's choice until
  there is sign-in. The mock session can be forged, so gating the proxy on it would protect nothing. #41 gates the proxy
  on a real session.
- The email address in the query of the verify-email and magic-link pages, which ends up in history and server logs:
  a lookup on the server can replace it.

## Consequences

- **Good:** every screen state can be reached by hand and in tests, on the server and in the browser.
- **Good:** #41 swaps one adapter per app.
- **Bad: the mock is in every build until #41.** Its cookie and tokens are unsigned base64 JSON: anyone can write a
  session cookie with `role: "admin"`, or a magic-link token for any email. That opens admin pages and the admin
  features behind the proxy, which [ADR-0017](ADR-0017-admin-key-until-sign-in.md) already leaves open to anyone who can
  reach the admin site. Keep the admin site off the public internet until #41.
- **Bad:** being stateless, the mock forgets a changed password or a turned-on two-factor at the next sign-in, accepts a
  backup code more than once, and "sign out everywhere" ends only this session.
- The demo notice is the only sign that sign-in is not real. Screenshots and demos show it.

## Look at this again when

- #41 starts: remove `@repo/auth/mock` from the apps, the demo notice and notes, and the mock cookies.
- Someone wants to deploy before #41: put the admin site behind a VPN or a password at the proxy first.
