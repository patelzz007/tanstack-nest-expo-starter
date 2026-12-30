# @repo/auth

What the auth screens of web, admin and mobile share: the gateway ports, the outcomes they answer with, the steps that
follow each outcome, the messages, the session state, and the React DOM forms of web and admin. The API's auth endpoints
do not exist yet (#33), so a mock implements the gateway until #41 swaps in the real client behind the same interface.
Why it is one package: [ADR-0021](../../docs/decisions/ADR-0021-shared-auth-package.md).

It is consumed as source, like `@repo/ui`: there is no build step.

## Structure

| Import                                | Contains                                                                                                                           | Who may import it                                                                                    |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `@repo/auth`                          | Ports, outcomes, the application functions, `AUTH_MESSAGES`, `AUTH_PROVIDERS`, `createSessionState`. No React, DOM or React Native | Every app's `features/auth`                                                                          |
| `@repo/auth/react`                    | `AuthGatewayProvider`, `useAuthGateway`                                                                                            | Web and admin's `router.tsx` and `features/auth/application` (lint). Mobile has a context of its own |
| `@repo/auth/web/<file>`               | The forms, panels and banners of web and admin, one file each                                                                      | Web and admin screens and routes. Never mobile (lint)                                                |
| `@repo/auth/web/cookie-session-store` | `createCookieSessionStore`: the session store of web and admin                                                                     | Web and admin's `features/auth/infrastructure`                                                       |
| `@repo/auth/mock`                     | `createMockAuthGateway`, the demo scenarios, `createMemorySessionStore`, `demoTokenFor`                                            | An app's `features/auth/infrastructure` and the phone's `src/runtime` only (lint)                    |

| Path               | Look here for                                                                    |
| ------------------ | -------------------------------------------------------------------------------- |
| `src/ports/`       | The narrow ports: one reader for queries, and one gateway per family of commands |
| `src/outcomes.ts`  | The outcome unions, `AuthUnavailableError` and `SignedOutError`                  |
| `src/application/` | Code that every app runs the same way: commands, steps, messages, return-to      |
| `src/mock/`        | The mock gateway, its scenarios and its `mock.` tokens                           |
| `src/providers.ts` | `AUTH_PROVIDERS`: the six sign-in providers, with their logos as glyph data      |
| `src/react/`       | The gateway's React context                                                      |
| `src/web/`         | The web forms (React DOM, `@repo/ui`, TanStack Form) and the cookie store        |

## Key conventions

- **Queries and commands are apart.** `SessionReader` holds the three queries (`getSession`, `getInvite`,
  `listPasskeys`); every other method is a command on a narrower port. `AuthGateway` joins them for injection, with
  `mode: "mock" | "live"`.
- **Expected failures are outcomes, not exceptions.** A wrong password is `{ kind: "invalidCredentials" }`. Only a
  server that cannot be reached (`AuthUnavailableError`) and a session that ended under a signed-in screen
  (`SignedOutError`) throw.
- **No answer says whether an email is registered.** Registering, a reset link and a magic link all answer
  `emailSent`, and a wrong email and a wrong password are the same `invalidCredentials`.
- **A session store holds one opaque string.** The gateway encodes and validates what is in it.
- **The forms hold no router and no copy of the app's.** They take their commands as props and report the next step;
  every string has an English default that a `copy` or `labels` prop replaces.

## The application functions

Each app's `features/auth/application` binds these to its gateway; screens never call the gateway.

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

`signInWithProvider` follows a provider's `redirect` only to an `https://` URL of at most 2048 characters with no white
space or control characters; anything else becomes an `error`
([ADR-0025](../../docs/decisions/ADR-0025-links-and-redirects-from-outside.md)).

## How an app wires it

Web, as admin does it too. The phone does the same in `features/auth/infrastructure/auth-runtime.ts` and its own
`AuthRuntimeProvider`; see the [mobile README](../../apps/mobile/README.md#sign-in-and-the-account).

1. **Choose the adapters** in `features/auth/infrastructure/auth-gateway.ts`, the only file that names the mock:

   ```ts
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
   ```

2. **Make it once per request or tab** in `router.tsx`: put it in the router context as `auth`, and wrap the app in
   `<AuthGatewayProvider gateway={auth}>`. The root route's `beforeLoad` reads the session with `readSession(context.auth)`,
   on the server and again in the browser, and each guarded page's `beforeLoad` decides from it.
3. **Bind the commands** in `features/auth/application`:

   ```ts
   export function useSignInCommands(): SignInCommands {
     const gateway = useAuthGateway();
     return useMemo(
       (): SignInCommands => ({
         signIn: (input: SignInInput): Promise<AuthStep> => signIn(gateway, input),
         // …the other sign-in commands
       }),
       [gateway],
     );
   }
   ```

4. **Give them to a form** in the route, with where each step leads:

   ```tsx
   <SignInForm actions={useSignInCommands()} onNextStep={followStep} forgotPassword={<Link to="/auth/forgot-password">…</Link>} />
   ```

5. **Let Tailwind see the forms:** the app's stylesheet needs `@source "../../../packages/auth/src/web";`, or the forms
   render unstyled in the build.

## The web forms

All take their commands as `actions` (or one prop per command on the account forms) and report through `onNextStep` or
`onDone` / `onSignedOut`. An `error` step is shown by the form itself, beside its field when it names one. No form
renders a page heading, a layout or a router link; links come in as props.

| File                                                                                                                              | What it is                                                                                                        |
| --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `sign-in-form`, `register-form`, `forgot-password-form`, `reset-password-form`, `two-factor-form`, `accept-invite-form`           | The sign-in family                                                                                                |
| `check-email-panel`                                                                                                               | "Check your inbox" with "Send it again"                                                                           |
| `open-link-panel`                                                                                                                 | Opens an emailed link once in the browser. With `signedInAs` and `onStaySignedIn`, it asks first                  |
| `profile-form`, `change-password-form`, `two-factor-settings`, `passkey-settings`, `sign-out-everywhere`, `delete-account-dialog` | The account family                                                                                                |
| `text-field`, `new-password-field`                                                                                                | Shared fields. The new password lists the four rules from the first render, and the meter once something is typed |
| `demo-banner`                                                                                                                     | "Demo sign-in: accounts are not real and no email is sent." Show it while `mode` is `"mock"`                      |
| `demo-note`                                                                                                                       | The demo accounts and "Open the link", from data the app's infrastructure passes in                               |

`ProfileForm` takes `emailReadOnly` for an app that cannot open the link a new address is sent to, as admin: the address
is shown but not sent as changed.

Each file exports its English defaults (`SIGN_IN_FORM_COPY`, `PROFILE_FORM_LABELS` and so on). The forms validate with
the schemas of `@repo/contracts` and send what the schema parsed, so an email is trimmed and lower-cased.

## The mock

`createMockAuthGateway({ sessionStore, latencyMs, wait, now })` keeps no state of its own. The session record (the
session, plus the passkeys an account page adds) is written to the `SessionStore`, and every link and two-factor
challenge carries its data in a `mock.<base64url JSON>` token. A server render and the browser read the same cookie, and
a reload loses nothing. Commands wait `latencyMs` (the apps use 400 ms in a browser and on the phone, 0 on the server and
in tests); queries never wait. Nothing is signed: see [ADR-0022](../../docs/decisions/ADR-0022-mock-sign-in-until-41.md).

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

While the mock is the gateway, every auth and account page shows the demo banner, on web, admin and mobile. The apps
decide that from `gateway.mode`, not from the mock itself.

## Testing with fakes

- **The mock is the fake.** `createMockAuthGateway({ sessionStore: createMemorySessionStore(), latencyMs: 0 })` answers
  at once, with the real messages. `test/web/support.ts` wraps it as `mockGateway()`, and `deferred()` gives a promise a
  test settles by hand, to look at a form while a command runs. A form's test passes actions that bind the real
  application functions to it, as an app does; for a state the mock cannot reach, an action returns that step itself.
- **Environments.** Tests run in Node. A web form's test starts with `/** @vitest-environment jsdom */`. jest-dom is set
  up in `test/setup.ts`, and `test/axe.ts` runs axe. The two-factor form's code input needs
  `document.elementFromPoint = () => null` in jsdom.
- **In the apps:** web `test/auth/session.ts` and admin `test/auth/sessions.ts` make a signed-in cookie through the mock,
  for the browser or a request. Mobile has fakes for both Expo modules; see its README.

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
`@tanstack/react-start/server`, imported inside `import.meta.env.SSR`, so the server reads the request and never writes
(a write throws `ServerCookieWriteError`); in the browser leave it out, and the store reads and writes `document.cookie`.

The browser can read this cookie, which is fine for the mock: its record holds no secret and opens nothing in the API.
#41 replaces it with an HTTP-only cookie that the API sets.

## Checks

```sh
pnpm --filter @repo/auth typecheck
pnpm --filter @repo/auth test
```

Coverage is part of the root `pnpm coverage`, at 100%.
