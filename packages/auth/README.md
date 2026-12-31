# @repo/auth

What the auth screens of web, admin and mobile share: the gateway ports, the outcomes they answer with, the steps that
follow each outcome, the messages, the session state, and the React DOM forms of web and admin. The API's auth endpoints
do not exist yet (#33), so every app wires the local gateway, which signs in whoever types an email address and a
password and keeps only what was typed, until #41 swaps in the real client behind the same interface
([ADR-0029](../../docs/decisions/ADR-0029-local-sign-in-until-41.md)). The tests use a fake with fixed answers
([ADR-0026](../../docs/decisions/ADR-0026-auth-screens-ui-only.md)).
Why it is one package: [ADR-0021](../../docs/decisions/ADR-0021-shared-auth-package.md). Why its web forms stay here,
as rule 60's recorded exception: [ADR-0028](../../docs/decisions/ADR-0028-auth-structure-under-rule-60.md).

It is consumed as source, like `@repo/ui`: there is no build step.

## Structure

| Import                                | Contains                                                                                                                                                     | Who may import it                                                                                    |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| `@repo/auth`                          | Ports, outcomes, the application functions, `AUTH_MESSAGES`, `AUTH_PROVIDERS`, `createSessionState`, `createLocalAuthGateway`. No React, DOM or React Native | Every app's `features/auth`                                                                          |
| `@repo/auth/react`                    | `AuthGatewayProvider`, `useAuthGateway`                                                                                                                      | Web and admin's `router.tsx` and `features/auth/application` (lint). Mobile has a context of its own |
| `@repo/auth/web/<file>`               | The forms and panels of web and admin, one file each                                                                                                         | Web and admin screens and routes. Never mobile (lint)                                                |
| `@repo/auth/web/cookie-session-store` | `createCookieSessionStore`: the session store of web and admin, which their local gateway uses until #41                                                     | Web and admin's `features/auth/infrastructure`, and their tests                                      |
| `@repo/auth/testing`                  | `createFakeAuthGateway`, the test accounts, `createMemorySessionStore`, `testTokenFor`                                                                       | Tests only. Lint refuses it in every `apps/*/src` and `packages/*/src`                               |

| Path               | Look here for                                                                         |
| ------------------ | ------------------------------------------------------------------------------------- |
| `src/ports/`       | The narrow ports: one reader for queries, and one gateway per family of commands      |
| `src/outcomes.ts`  | The outcome unions, `AuthUnavailableError` and `SignedOutError`                       |
| `src/application/` | Code that every app runs the same way: commands, steps, messages, return-to           |
| `src/adapters/`    | The local gateway                                                                     |
| `src/testing/`     | The tests' fake gateway, its accounts and its `fake.` tokens                          |
| `src/providers.ts` | `AUTH_PROVIDERS`: the six sign-in providers, with their logos as glyph data           |
| `src/react/`       | The gateway's React context                                                           |
| `src/web/`         | The web forms (React DOM, `@repo/ui`, TanStack Form) and the cookie store             |
| `test/`            | The tests' support files: setup, axe, and the web forms' helpers and account fixtures |

Each test sits in a `__tests__/` folder beside the code it tests, such as `src/web/__tests__/sign-in-form.test.tsx`
and `src/testing/__tests__/fake-gateway.test.ts` (rule 11).

## Key conventions

- **Queries and commands are apart.** `SessionReader` holds the three queries (`getSession`, `getInvite`,
  `listPasskeys`); every other method is a command on a narrower port. `AuthGateway` joins them for injection.
- **Expected failures are outcomes, not exceptions.** A wrong password is `{ kind: "invalidCredentials" }`. Only a
  server that cannot be reached (`AuthUnavailableError`) and a session that ended under a signed-in screen
  (`SignedOutError`) throw. A passkey or a provider's account that belongs to no account here is `notLinked`.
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
reached becomes an `error` with `AUTH_MESSAGES.unavailable`, so the form keeps what was typed; any other exception is a
bug and is not caught.

`signInWithProvider` follows a provider's `redirect` only to an `https://` URL of at most 2048 characters with no white
space or control characters; anything else becomes an `error`
([ADR-0025](../../docs/decisions/ADR-0025-links-and-redirects-from-outside.md)).

## How an app wires it

Web, as admin does it too. The phone does the same in `features/auth/infrastructure/auth-runtime.ts` and its own
`AuthRuntimeProvider`; see the [mobile README](../../apps/mobile/README.md#sign-in-and-the-account).

1. **Choose the gateway** in `features/auth/infrastructure/auth-gateway.ts`, the only file that names one. Until #41
   it is the local gateway over the app's cookie, read on the server through `getCookie`:

   ```ts
   export function startAuthGateway(): AuthGateway {
     const sessionStore = import.meta.env.SSR
       ? createCookieSessionStore({ name: SESSION_COOKIE, readServerCookie: readRequestCookie })
       : createCookieSessionStore({ name: SESSION_COOKIE });
     return createLocalAuthGateway({ sessionStore, role: RoleSchema.enum.user });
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

4. **Give them to a form** in the page's screen (`features/auth/sign-in-screen.tsx`), with where each step leads.
   `useFollowStep` (`features/auth/hooks/use-follow-step.ts`) asks the application where a step leads and moves there
   with the router:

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

`ProfileForm` takes `emailReadOnly` for an app that cannot open the link a new address is sent to, as admin: the address
is shown but not sent as changed.

Each file exports its English defaults (`SIGN_IN_FORM_COPY`, `PROFILE_FORM_LABELS` and so on). The forms validate with
the schemas of `@repo/contracts` and send what the schema parsed, so an email is trimmed and lower-cased.

## The local gateway

`createLocalAuthGateway({ sessionStore, role, now?, random? })` is the gateway of every app until #41: web and admin
over their own cookie, the phone over secure storage. It talks to no server and holds no data of its own, and it checks
nothing, so it protects nothing ([ADR-0029](../../docs/decisions/ADR-0029-local-sign-in-until-41.md)):

- **Any email the schema accepts and any password the form accepts sign in**, as that address, with the `role` the app
  gives (`admin` in the admin app). The name is the one given when registering, or the part of the address before `@`.
- **It keeps one record in the store**, as JSON read back through a schema: the account this device remembers, its
  passkeys (at most ten, newest first) and until when it is signed in (`null` once signed out). The remembered account
  is the last address typed into a form that signs in or sends a sign-in link; another address starts a new account and
  forgets the last.
- **The sign-ins that come with no address use the remembered account.** A provider signs it in; a passkey does when
  one was added on this device; an emailed link or the two-factor page opens with any token. Without one, a provider
  or a passkey answers `notLinked`, which the form shows as "sign in with your email first", and a link answers
  `expired`.
- **Two-factor** is asked for once the account turned it on, and any code of the right shape passes. The secret, the
  backup codes, the challenges and the IDs are made at runtime with `random` (`Math.random` unless given).
- **The account commands** work on the record: a new name and address are saved at once, any current password is
  accepted, signing out keeps the remembered account, and deleting the account clears the store.
- It never throws `AuthUnavailableError`; that path stays for #41's client, and the tests reach it through the fake or
  a wrapped gateway.

## Testing with fakes

- **The tests' fake** is `createFakeAuthGateway({ sessionStore, latencyMs, wait, now })` from `@repo/auth/testing`. No
  app or package ships it; lint refuses the import outside tests. It keeps no state of its own: the session record (the
  session, plus the passkeys an account page adds) is written to the `SessionStore`, and every link and two-factor
  challenge carries its data in a `fake.<base64url JSON>` token. It answers at once unless a test passes `latencyMs`.
- **Its accounts.** Every test account's password is `TEST_PASSWORD`. None is a real credential.

  | Email or token (`TEST_EMAILS`, `TEST_INVITE_TOKEN`, `TEST_EXPIRED_TOKEN`) | Result                                                             |
  | ------------------------------------------------------------------------- | ------------------------------------------------------------------ |
  | `signsIn`                                                                 | Signs in                                                           |
  | `twoFactor`                                                               | Asks for `TEST_TWO_FACTOR_CODE`, or `TEST_BACKUP_CODE`             |
  | `admin`                                                                   | An admin, with two-factor on                                       |
  | `unverified`                                                              | Has not verified the email address                                 |
  | `rateLimited`                                                             | Too many attempts (15 minutes), for every form that takes an email |
  | `offline`                                                                 | Throws `AuthUnavailableError`, for every form that takes an email  |
  | A wrong password, or any other email                                      | `invalidCredentials`                                               |
  | A passkey, any provider                                                   | Signs in as `signsIn`                                              |
  | Register, forgot password, magic link                                     | Always `emailSent`                                                 |
  | `TEST_INVITE_TOKEN`                                                       | A valid admin invitation for `TEST_INVITE.email`                   |
  | `TEST_EXPIRED_TOKEN`                                                      | Expired, on every token page                                       |

  Links expire after an hour. A magic link or verification link to an address without an account signs in as a new,
  verified account. `testTokenFor(purpose, email, now, name?)` gives the token an email would hold, for a test that
  opens the link. Being stateless, the fake forgets a changed password or a turned-on two-factor at the next sign-in,
  accepts a backup code more than once, and ends only this session on "sign out everywhere".

- **In this package.** `test/web/support.ts` wraps the fake as `fakeGateway()`, and `deferred()` gives a promise a test
  settles by hand, to look at a form while a command runs. A form's test passes actions that bind the real application
  functions to it, as an app does; for a state the fake cannot reach, an action returns that step itself.
- **Environments.** Tests run in Node. A web form's test, in `src/web/__tests__/`, starts with
  `/** @vitest-environment jsdom */`. jest-dom is set up in `test/setup.ts`, and `test/axe.ts` runs axe. The two-factor
  form's code input needs `document.elementFromPoint = () => null` in jsdom.
- **In the apps:** a setup file puts the fake in place of the app's gateway: `test/setup.ts` on web,
  `test/setup-auth.ts` on admin, `jest.setup.ts` on the phone. Web `test/auth/session.ts` and admin
  `test/auth/sessions.ts` make a signed-in cookie through it. A test of the app as it ships unmocks it and signs in with whatever it types through the
  local gateway. Mobile has fakes for both Expo modules; see its README.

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
`Max-Age` 30 days, and `Secure` on https. Give each app its own name (the apps use `web_session` and `admin_session`,
the tests `web_test_session` and `admin_test_session`), because cookies are shared by every port of a host. On the
server pass `readServerCookie: () => getCookie(name)` from
`@tanstack/react-start/server`, imported inside `import.meta.env.SSR`, so the server reads the request and never writes
(a write throws `ServerCookieWriteError`); in the browser leave it out, and the store reads and writes `document.cookie`.

The browser can read this cookie. Web and admin keep the local gateway's record in it, and their tests the fake's;
neither holds a secret or opens anything. #41 decides whether the API client keeps it or an HTTP-only cookie that the API sets replaces
it.

## Checks

```sh
pnpm --filter @repo/auth typecheck
pnpm --filter @repo/auth test
```

Coverage is part of the root `pnpm coverage`, at 100%.
