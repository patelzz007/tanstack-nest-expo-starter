# ADR-0029: Until #41, the apps sign in whoever types an email and a password, with no data of their own

- **Status:** Accepted (accepted 2027-01-01). Supersedes the gateway decision of
  [ADR-0026](ADR-0026-auth-screens-ui-only.md): the unconnected gateway is replaced, and nothing else of ADR-0026 is.
- **Decided by:** Owner for the outcome: "I wanted no mock data related stuffs in the UI.. It's purely UI, therefore
  when the user inputs any random email address & password, it should log the user in.." (2027-01-01). The coordinating
  agent set the defaults (an adapter on the ports, the cookie and secure stores, admin for everyone, the risk to record).
  The implementing agent chose each behaviour in the table below; the owner did not choose them separately.
- **Related:** [ADR-0017](ADR-0017-admin-key-until-sign-in.md), [ADR-0021](ADR-0021-shared-auth-package.md),
  [ADR-0024](ADR-0024-phone-session-and-biometric-unlock.md), [ADR-0025](ADR-0025-links-and-redirects-from-outside.md),
  [ADR-0026](ADR-0026-auth-screens-ui-only.md), [ADR-0028](ADR-0028-auth-structure-under-rule-60.md)
- **Source:** [#27](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/27),
  [#28](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/28),
  [#31](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/31),
  [#32](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/32),
  [#50](https://github.com/patelzz007/tanstack-nest-expo-starter/pull/50), the
  [plan](../initiatives/auth-ui/IMPLEMENTATION-PLAN.md)

## Context

[ADR-0026](ADR-0026-auth-screens-ui-only.md) removed the mock and wired an unconnected gateway into every app. Every
form then said "Sign-in is not connected yet.", so nobody could sign in, and the account, security, two-factor and
passkey pages, admin's no-access page and the phone's unlock screen could not be seen in the running apps.

The owner wanted the opposite: no mock data, but a sign-in that works on whatever is typed. No fixed accounts,
passwords, codes, tokens, banners or demo notes come back.

## Options

| Option                                                                      | For                                                                    | Against                                                       |
| --------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------- |
| **A local gateway that accepts any well-formed input and keeps only that**  | No data in any build; every page can be used; the port does not change | Anyone can "sign in" to a deployed build with anything        |
| Ship the tests' fake                                                        | Already written                                                        | Fixed accounts and passwords: the mock data the owner refused |
| Keep the unconnected gateway                                                | Protects nothing it does not have to                                   | Not what the owner asked for                                  |
| A development-only gateway, the unconnected one in production. Not compared | A deployed build stays closed                                          | Not compared                                                  |

## Decision

**`createLocalAuthGateway({ sessionStore, role })`** in `packages/auth/src/adapters/local-auth-gateway.ts`, built only
on the `AuthGateway` and `SessionStore` ports. It talks to no server and holds no data of its own. It keeps one record
in the store: the account this device remembers, its passkeys (at most ten, newest first) and until when it is signed
in (`null` once signed out). It never checks a password, a code or a token, because there is nothing to check them
against. Every app's composition root wires it:

| App    | File                                           | Store                                                          | Role    |
| ------ | ---------------------------------------------- | -------------------------------------------------------------- | ------- |
| web    | `features/auth/infrastructure/auth-gateway.ts` | `createCookieSessionStore`, cookie `web_session`               | `user`  |
| admin  | `features/auth/infrastructure/auth-gateway.ts` | `createCookieSessionStore`, cookie `admin_session`             | `admin` |
| mobile | `features/auth/infrastructure/auth-runtime.ts` | `createSecureSessionStore` (expo-secure-store, `auth.session`) | `user`  |

On the server, web and admin read the cookie through `getCookie` and never write it, so the `beforeLoad` guards and the
server render see whoever signed in. On the phone the session outlives a launch, and biometric unlock
([ADR-0024](ADR-0024-phone-session-and-biometric-unlock.md)) guards it at launch and after the background.

**The device remembers one account**: the last address typed into a form that signs in or sends a sign-in link (sign
in, register, a magic link, a new verification email). A new address starts a new account, signed out, and forgets
the last one; the same address is the same account, with its name, passkeys and two-factor setting. Every sign-in that
comes with no address uses that account, or says there is none. Nobody is invented.

| What                                      | Behaviour                                                                                                                                                                                                                                    | Why                                                                                                                                |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Sign in                                   | Any email the schema accepts and any password the form accepts sign in as that email. Named after the part before `@`, or the name given when registering                                                                                    | The owner's words. The name comes from what was typed, not from a made-up person                                                   |
| Two-factor at sign-in                     | Asked for only when the remembered account turned it on; any six digits or backup code of the right shape pass                                                                                                                               | The record is something to decide on, so the two-factor page is reached the way it will be with the API                            |
| Two-factor page opened by hand            | Any challenge signs in as the remembered account; with none, "That took too long. Sign in again." and the sign-in page                                                                                                                       | The challenge carries nothing to check; without an account there is nobody to sign in                                              |
| Passkey                                   | Signs in as the remembered account when it added a passkey on this device, and marks the newest one used. Otherwise `notLinked`: "No passkey here is linked to an account yet. Sign in another way, then add one in your security settings." | A passkey belongs to a device; without one, the email form is the way in, and it says so                                           |
| Provider (Google and the rest)            | Signs in as the remembered account, asking for two-factor if it is on. Otherwise `notLinked`: "No account here is linked to that sign-in yet. Sign in with your email and a password first."                                                 | There is no provider to name a person; the last address typed here is the least surprising, and nothing is invented                |
| Register                                  | Remembers the name and address, and answers `emailSent`, so the verify-email page says the email is on its way, as the steps already define success                                                                                          | `register` can only answer `emailSent`; signing in silently under "check your email" would mislead. Signing in then keeps the name |
| Forgot password, magic link, resend       | `emailSent` for the address typed. Forgot password does not remember the address                                                                                                                                                             | A reset link signs nobody in, so it needs no account                                                                               |
| Reset link (`?token=`)                    | Any token: the password is "saved", and the sign-in page says so                                                                                                                                                                             | No password is kept                                                                                                                |
| Magic link, verification link (`?token=`) | Any token signs in as the remembered account (two-factor first if on). With none: "This link has expired or was used already."                                                                                                               | The port's `expired` covers a link never issued; the gateway sees only the token, not the page's `?email=`                         |
| Admin invitation (`?token=`)              | Valid for the remembered address, for a week, with no sender; the page says "You are invited to the admin app." Accepting signs in with the name chosen. With none: expired                                                                  | `InviteSchema.invitedBy` is optional now, so no name is made up                                                                    |
| Profile                                   | A new name and a new address are saved at once (`profileUpdated`)                                                                                                                                                                            | No email can verify the new address, so waiting for one would never end                                                            |
| Change password, delete account           | Any current password is accepted. Deleting clears the store: the device forgets the account                                                                                                                                                  | No password is kept                                                                                                                |
| Two-factor setup, backup codes            | A 32-character base32 secret and eight `XXXX-XXXX` codes, made at runtime with `Math.random` (or the `random` option)                                                                                                                        | Never fixed strings. Nothing made is a secret, because no code is checked                                                          |
| Passkeys                                  | The list starts empty; adding one names it "Passkey on this device"; removing works. The port has no rename                                                                                                                                  | Kept in the record, so they show on the server and after a reload                                                                  |
| Sign out, sign out everywhere             | End the session and keep the remembered account. "Everywhere" is this device, the only place it is signed in                                                                                                                                 | So a passkey or a provider can sign the same account in again                                                                      |
| Admin                                     | Everyone the admin app signs in is an admin. The no-access page keeps its rule, a session without the admin role, which only a cookie made elsewhere can carry                                                                               | Anyone who can open the admin app may use it, as ADR-0017 already let anyone reach its API through it                              |
| A server that cannot be reached           | The local gateway never throws it. `AuthUnavailableError` and its paths stay, for #41's client; the tests' fake and wrapped gateways in the apps' tests reach them                                                                           | Every form keeps its error and pending states                                                                                      |

**A new outcome, `notLinked`**, joins `PasskeySignInOutcome` and `ProviderSignInOutcome`: the passkey or the provider's
account belongs to no account here. The API of #41 can answer it too, for a removed passkey or a provider account that
was never linked. The shared steps show it as an error on the email form, with `AUTH_MESSAGES.passkeyNotLinked` and
`AUTH_MESSAGES.providerNotLinked`.

**The unconnected gateway goes**: `createUnconnectedAuthGateway`, `AuthNotConnectedError`, `AUTH_MESSAGES.notConnected`
and `unavailableMessage`. Nothing wires them, and #41 replaces the local gateway with the API client, not with them.

**What stays from ADR-0026:** no demo banner, notes, guides or fixed data in any build; the tests' fake in
`@repo/auth/testing`, with its fixed answers, for the tests only; the lint (`TEST_ONLY_AUTH`) that refuses it in
shipped code; the page guards.

## Risk

**A deployed build lets anyone "sign in" with anything, and anyone can make a session cookie by hand.** The local
gateway checks nothing, and its record is plain JSON in a cookie the browser can read and change. That protects nothing
new: the admin app's server adds the admin API key to every call it forwards, for any caller
([ADR-0017](ADR-0017-admin-key-until-sign-in.md)), so whoever reaches the admin app could already use the admin API.
Keep the admin site off the public internet until #41, as the admin README already asks.

## What changed in the older records

- [ADR-0026](ADR-0026-auth-screens-ui-only.md) is superseded in part: its unconnected gateway and its message are gone,
  and the signed-in checks it moved out of `test:ssr` are back. Its "no demo data" and "the fake for tests only" stand.
- [ADR-0021](ADR-0021-shared-auth-package.md): the composition roots wire the local gateway, and `@repo/auth` exports
  `createLocalAuthGateway` in place of `createUnconnectedAuthGateway`.
- [ADR-0024](ADR-0024-phone-session-and-biometric-unlock.md): the secure session store now holds a session, so
  biometric unlock guards the account screens in the running app.
- [ADR-0025](ADR-0025-links-and-redirects-from-outside.md) is unchanged: the question before an emailed link switches
  accounts and the https-only redirect still apply.
- [ADR-0028](ADR-0028-auth-structure-under-rule-60.md) is unchanged: `infrastructure/` is still the one place that
  names the gateway.

## Consequences

- **Good:** every page can be used and screenshotted in the running apps: the account, security, two-factor and passkey
  pages, admin's home and todos, and the phone's unlock screen.
- **Good:** no account, password, code or token is in any build; everything shown was typed by the person using it.
- **Good:** `test:ssr` again renders the signed-in pages on the built server with a cookie the build accepts: web's
  `/todos`, `/account` and `/account/security`, admin's home, todos and account pages, and the hydration of the todos.
- **Good:** #41 still swaps one function per app.
- **Bad:** see [Risk](#risk). A deployed build looks signed in to anyone who types anything.
- **Bad:** one remembered account per device. Typing another address forgets the last one, with its passkeys.
- **Bad:** the verify-email and magic-link pages' `?email=` is not used to open a link: the gateway sees only the token.
  On this device the two are the same address unless the URL was edited by hand.

## Look at this again when

- #41 lands: the API client replaces the local gateway in the three composition roots, and the risk above ends.
- The admin app is deployed where strangers can reach it before #41: wire the local gateway in development only.
