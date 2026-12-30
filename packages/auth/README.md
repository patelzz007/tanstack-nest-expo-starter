# @repo/auth

What the auth screens of web, admin and mobile share: the gateway ports, the outcomes they answer with, and the session
state. The API's auth endpoints do not exist yet (#33), so a mock implements the gateway until #41 swaps in the real
client behind the same interface.

It is consumed as source, like `@repo/ui`: there is no build step.

## Structure

| Import                                | Contains                                                                | Who may import it                                                                 |
| ------------------------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `@repo/auth`                          | Ports, outcomes, `createSessionState`. No React, DOM or React Native    | Every app's auth application layer                                                |
| `@repo/auth/react`                    | `AuthGatewayProvider`, `useAuthGateway`                                 | Every app's root and auth application layer                                       |
| `@repo/auth/web/cookie-session-store` | `createCookieSessionStore`: the session store of web and admin          | Web and admin's `features/auth/infrastructure`                                    |
| `@repo/auth/mock`                     | `createMockAuthGateway`, the demo scenarios, `createMemorySessionStore` | An app's `features/auth/infrastructure` and the phone's `src/runtime` only (lint) |

| Path               | Look here for                                                                    |
| ------------------ | -------------------------------------------------------------------------------- |
| `src/ports/`       | The narrow ports: one reader for queries, and one gateway per family of commands |
| `src/outcomes.ts`  | The outcome unions, `AuthUnavailableError` and `SignedOutError`                  |
| `src/application/` | Code that every app runs the same way                                            |
| `src/mock/`        | The mock gateway, its scenarios and its `mock.` tokens                           |
| `src/providers.ts` | `AUTH_PROVIDERS`: the six sign-in providers, with their logos as glyph data      |

## Key conventions

- **Queries and commands are apart.** `SessionReader` holds the three queries (`getSession`, `getInvite`,
  `listPasskeys`); every other method is a command on a narrower port. `AuthGateway` joins them for injection.
- **Expected failures are outcomes, not exceptions.** A wrong password is `{ kind: "invalidCredentials" }`. Only a
  server that cannot be reached (`AuthUnavailableError`) and a session that ended under a signed-in screen
  (`SignedOutError`) throw.
- **No answer says whether an email is registered.** Registering, a reset link and a magic link all answer
  `emailSent`, and a wrong email and a wrong password are the same `invalidCredentials`.
- **A session store holds one opaque string.** The gateway encodes and validates what is in it.

## The application functions

Each app's `features/auth/application` wraps these with its own navigation; screens never call the gateway.

| Function                                                                                                                                                                                                                                        | Gives                                           |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `signIn`, `verifyTwoFactor`, `redeemBackupCode`, `signInWithPasskey`, `signInWithProvider`, `requestMagicLink`, `signInWithMagicLink`, `register`, `verifyEmail`, `resendVerification`, `requestPasswordReset`, `resetPassword`, `acceptInvite` | `AuthStep`                                      |
| `updateProfile`, `changePassword`, `startTwoFactorSetup`, `confirmTwoFactorSetup`, `disableTwoFactor`, `regenerateBackupCodes`, `addPasskey`, `removePasskey`, `signOut`, `signOutEverywhere`, `deleteAccount`                                  | `AccountResult<T>`                              |
| `safeReturnTo(candidate)`                                                                                                                                                                                                                       | A safe path, or `undefined`                     |
| `passwordStrength(password)`                                                                                                                                                                                                                    | The meter's level, label, percent and checklist |

`AuthStep` says what the screen does next: `go` (signed in), `twoFactor`, `verifyEmail`, `checkEmail`, `signIn` (with
a message, after a reset), `linkExpired`, `redirect` (to a provider) or `error` (with the field to show it beside, if
any). `AccountResult` is `done`, `error` or `signedOut`. Every message is in `AUTH_MESSAGES`. A server that cannot be
reached becomes an `error`, so the form keeps what was typed; any other exception is a bug and is not caught.

## The mock

`createMockAuthGateway({ sessionStore, latencyMs, wait, now })` keeps no state of its own. The session record (the
session, plus the passkeys an account page adds) is written to the `SessionStore`, and every link and two-factor
challenge carries its data in a `mock.<base64url JSON>` token. A server render and the browser read the same cookie, and
a reload loses nothing. Commands wait `latencyMs` (use about 400 ms in a browser, 0 on the server and in tests);
queries never wait.

Every demo account's password is `Correct-horse-battery-7`. None is a real credential.

| Email or token                        | Result                                                             |
| ------------------------------------- | ------------------------------------------------------------------ |
| `alex@example.com`                    | Signs in                                                           |
| `twofactor@example.com`               | Asks for a two-factor code: `123456`, or backup code `ABCD-1234`   |
| `admin@example.com`                   | An admin, with two-factor on                                       |
| `unverified@example.com`              | Has not verified the email address                                 |
| `limited@example.com`                 | Too many attempts (15 minutes), for every form that takes an email |
| `offline@example.com`                 | Throws `AuthUnavailableError`, for every form that takes an email  |
| A wrong password, or any other email  | `invalidCredentials`                                               |
| A passkey, any provider               | Signs in as alex                                                   |
| Register, forgot password, magic link | Always `emailSent`                                                 |
| `mock.invite`                         | A valid admin invitation for `new.admin@example.com`               |
| `mock.expired`                        | Expired, on every token page                                       |

Links expire after an hour. A magic link or verification link to an address without an account signs in as a new,
verified account. `demoTokenFor(purpose, email, now, name?)` gives the token an email would hold, for the demo note's
"Open the link".

What a stateless mock cannot do: a changed password or a turned-on two-factor is forgotten at the next sign-in, a backup
code works more than once, and "sign out everywhere" ends only this session.

## Provider logos

`AUTH_PROVIDERS` holds each provider's name and logo as `{ viewBox, paths: { d, fill }[] }`, the shape of `SvgGlyph` in
`@repo/ui` and `@repo/ui-native`, so both kits draw the same marks without depending on this package. Google, Microsoft
and Facebook keep their brand colours. Apple, GitHub and X are single-colour marks in `currentColor`: black in light
themes, white in dark.

The Apple, GitHub and X paths are from Remix Icon 4.9.0, under the Remix Icon License 1.0: use inside a larger product
is allowed, selling the icons on their own is not, and brand icons may only represent their brand. The relevant clauses
are quoted in `src/providers.ts`.

**Trademarks.** Every logo is a trademark of its owner and is shown only on the button that signs in with that service.
Using it implies no endorsement. Google and Apple publish rules for their sign-in buttons; they are reviewed in #37.

## The web session cookie

`createCookieSessionStore({ name, readServerCookie })` keeps the session in one cookie: `Path=/`, `SameSite=Lax`,
`Max-Age` 30 days, and `Secure` on https. Give each app its own name (`web_mock_session`, `admin_mock_session`), because
cookies are shared by every port of a host. On the server pass `readServerCookie: () => getCookie(name)` from
`@tanstack/react-start/server`, imported inside `import.meta.env.SSR`, so the server reads the request and never writes;
in the browser leave it out, and the store reads and writes `document.cookie`.

The browser can read this cookie, which is fine for the mock: its record holds no secret and opens nothing in the API.
#41 replaces it with an HTTP-only cookie that the API sets.
