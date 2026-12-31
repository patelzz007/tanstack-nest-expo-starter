# ADR-0026: The auth screens ship as UI only, with no mock data, until #41 connects sign-in

- **Status:** Accepted (accepted 2026-12-31). Supersedes [ADR-0022](ADR-0022-mock-sign-in-until-41.md). Partly
  superseded by [ADR-0029](ADR-0029-local-sign-in-until-41.md) (2027-01-01): the apps wire the local gateway, which signs
  in whoever types an email and a password, in place of the unconnected gateway, and `test:ssr` renders the signed-in
  pages again. The rest stands: no demo data in any build, and the fake for tests only.
- **Decided by:** Owner for the outcome: "remove all mock data that you used in the UI auth design … Just want pure UI
  only" (2026-12-31). The unconnected gateway, its message, the test-only fake, the lint rule and keeping the page
  guards were chosen by the implementing and coordinating agents; the owner did not choose them separately.
- **Related:** [ADR-0021](ADR-0021-shared-auth-package.md), [ADR-0022](ADR-0022-mock-sign-in-until-41.md),
  [ADR-0024](ADR-0024-phone-session-and-biometric-unlock.md), [ADR-0025](ADR-0025-links-and-redirects-from-outside.md)
- **Source:** [#26](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/26),
  [#27](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/27),
  [#28](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/28),
  [#31](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/31),
  [#32](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/32), the
  [plan](../initiatives/auth-ui/IMPLEMENTATION-PLAN.md)

## Context

[ADR-0022](ADR-0022-mock-sign-in-until-41.md) put a mock gateway in every build: fixed demo accounts, a demo password,
codes and tokens, a demo banner on every auth and account page, and demo notes with "Open the link". The owner does not
want any of it in the apps. The screens should be the UI alone until #41 connects them to the API.

The screens still need a gateway, because they are built on the `AuthGateway` port. The tests still need to reach every
state of every screen.

## Options

| Option                                                                | For                                                             | Against                                                                              |
| --------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| **An unconnected gateway in the apps, the fake in a test-only entry** | No data in any build; the port and the screens stay as they are | Nobody can sign in, so the account pages cannot be seen in the running app until #41 |
| Keep the mock, hide the banner and notes                              | The account pages still open by hand                            | The mock data is still in every build, which is what the owner refused               |
| Remove the gateway; the forms do nothing                              | Least code                                                      | The screens lose their states and the port; #41 would rebuild them                   |
| A fake HTTP server in development only. Not compared                  | Closer to #41                                                   | Not compared                                                                         |

## Decision

- **Every composition root wires `createUnconnectedAuthGateway()`** from `@repo/auth`: web's and admin's
  `features/auth/infrastructure/auth-gateway.ts`, and the phone's `features/auth/infrastructure/auth-runtime.ts`. It
  holds no data. Its session is always `null`, so every guarded page sends the person to sign in. Every command throws
  `AuthNotConnectedError`, a kind of `AuthUnavailableError`, and the shared steps turn it into the message "Sign-in is
  not connected yet." (`AUTH_MESSAGES.notConnected`). Each form still checks what was typed, shows that it is working,
  and keeps what was typed.
- **The admin invitation page says when it cannot be opened.** Looking an invitation up needs the server. Without one,
  the page says "This invitation could not be opened" and offers Try again.
- **No demo UI.** The demo banner, the demo notes, "Open the link", the demo guides and the register name that only the
  demo's link carried are gone from web, admin, mobile and `@repo/auth/web`. The gateway has no `mode` any more.
- **The fake is for tests only.** The old mock moved to `@repo/auth/testing`, with test words in place of demo ones:
  `createFakeAuthGateway`, `TEST_PASSWORD`, `TEST_EMAILS`, `testTokenFor` and `fake.` tokens. It answers at once unless
  a test asks for a delay. The demo scenarios are gone. Each app's tests put it in place of the app's gateway: a Vitest
  setup file on web and admin, `jest.setup.ts` on the phone. A test of the app as it ships unmocks it.
- **Lint refuses `@repo/auth/testing` in shipped code.** One `TEST_ONLY_AUTH` pattern in `vite.config.ts` is listed in
  every block that sets `no-restricted-imports` for `apps/*/src` and `packages/*/src`, since a later block replaces an
  earlier one's list. Inside `@repo/auth`, a relative path to `src/testing` is refused too. Only `src/testing` itself is
  free.
- **The page guards stay.** Web's `/todos` and `/account*`, and admin's home, todos and `/account*`, still need a
  session. Without one, the server answers a redirect to `/auth/login` with `returnTo`, and `test:ssr` checks the status
  and the `Location` against the built server.
- **The session stores stay, unwired.** `createCookieSessionStore` (`@repo/auth/web/cookie-session-store`) and the
  phone's `createSecureSessionStore` are adapters of the `SessionStore` port, not data. Only the tests' fake uses them
  now; #41 decides whether the API client keeps them.

## What changed in the older records

- [ADR-0022](ADR-0022-mock-sign-in-until-41.md) is superseded. Its mock, demo accounts, demo notice and mock cookies
  (`web_mock_session`, `admin_mock_session`) are gone from the apps. What it said #41 replaces still holds for the admin
  proxy's key and the email in the verify-email and magic-link addresses.
- [ADR-0021](ADR-0021-shared-auth-package.md): the `@repo/auth/mock` entry is now `@repo/auth/testing`, for tests only,
  and lint refuses it in all shipped code, not only in screens and routes. The composition roots wire the unconnected
  gateway instead of the mock. The phone's runtime no longer carries demo data.
- [ADR-0024](ADR-0024-phone-session-and-biometric-unlock.md): the secure session store and biometric unlock are built
  and tested, but nothing is stored until #41, because nobody can sign in.
- [ADR-0025](ADR-0025-links-and-redirects-from-outside.md) is unchanged: the question before an emailed link switches
  accounts and the https-only redirect are tested through the fake.

## Consequences

- **Good:** no account, password, code, token or demo text is in any build. The forged-cookie risk of ADR-0022 is gone:
  a session cookie is not read by any app.
- **Good:** #41 still swaps one function per app. The screens, the steps and the port do not change.
- **Good:** the tests reach every state as before, through the fake, and coverage stays at 100%.
- **Bad: nobody can sign in in the running apps until #41.** The account pages, two-factor, passkeys and the signed-in
  todos cannot be seen by hand, only in tests. The screenshots on PR #50 that show the demo banner or notes show UI that
  no longer exists.
- **Bad: `test:ssr` lost real-build evidence for the signed-in pages.** It signed in through the mock's cookie; with no
  mock in the build it can only be signed out. These checks no longer run against the built server:
  - web: the todos' server-rendered content, its filters, the health check streamed in, and the hydration of `/todos`
  - admin: the API's answer in the HTML of a signed-in page, and the API's address kept out of it
  - both: the account pages' sections and passkeys in the server HTML, and the signed-in redirect away from the
    sign-in pages
  - admin: "no access" for an account that is not an admin, on the server

  The jsdom tests cover the same screens through the fake: the todos' content, filters, sorting and the API being
  down, the account pages, the redirects and "no access". Only admin's "the API's address is not in the HTML" has no
  stand-in; web still checks it on its home page. The guards' redirects and every public page's SSR, hydration and SEO
  checks still run against the built server.

## Look at this again when

- #41 lands: `test:ssr` signs in through the API, and the checks above go back to the built server.
- Someone needs to show the signed-in pages before #41: a development-only gateway would need a new record.
