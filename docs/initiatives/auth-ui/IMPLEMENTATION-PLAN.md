# Auth screens: implementation plan

Issues: [#26](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/26) with sub-issues #27–#32. The issues
are the requirements; this file records how they were built. The owner wrote #26 and approved the two new mobile
dependencies (`expo-local-authentication`, `expo-secure-store`). The plan's questions for the owner were settled on its
defaults by the coordinating agent, as listed under "Questions settled on their defaults". Branch `task/auth-ui`, from
`task/tanstack-query`; one pull request to that branch.

UI only: every app wires an unconnected gateway, with no mock data, until #41 connects the screens to the API's auth
endpoints (#33). The tests run on a fake ([ADR-0026](../../decisions/ADR-0026-auth-screens-ui-only.md)).

## Layout

| Path                                                      | Holds                                                                                                                                                                   | Built? |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| `packages/contracts/src/auth.ts`                          | Email, name and password schemas, the four password rules, session, roles, providers, every form's input, `ReturnToSchema`                                              | `dist` |
| `packages/seo`                                            | `PageSeo.indexable?: false`, `NOINDEX_DIRECTIVE`, `noindexTag()`                                                                                                        | `dist` |
| `packages/auth`                                           | Ports, outcomes, application functions, messages, providers (`.`); the tests' fake (`./testing`); React context (`./react`); web forms and the cookie store (`./web/*`) | Source |
| `packages/ui`                                             | `auth-layout`, `brand-mark`, `provider-logo`, `provider-buttons`, `password-field`, `theme-toggle-button`                                                               | Source |
| `packages/ui-native`                                      | `auth-sheet`, `brand-mark`, `provider-logo`, `provider-buttons`                                                                                                         | Source |
| `apps/web/src/features/auth`, routes                      | `/auth/*`, `/account`, `/account/security`, `/terms`, `/privacy`; guards; `/todos` needs sign-in                                                                        | Vite   |
| `apps/admin/src/features/auth`, routes                    | `/auth/*` with admin copy, `/auth/accept-invite`, `/auth/no-access`, account without delete; noindex                                                                    | Vite   |
| `apps/mobile/src/features/auth`, `src/app/{auth,account}` | Auth and account screens, secure session, biometric unlock                                                                                                              | Metro  |

## Design decisions

The decisions as built. Records: [ADR-0021](../../decisions/ADR-0021-shared-auth-package.md) (D1–D3),
[ADR-0022](../../decisions/ADR-0022-mock-sign-in-until-41.md) (D4, D5 as first built; superseded),
[ADR-0023](../../decisions/ADR-0023-admin-noindex.md) (D8),
[ADR-0024](../../decisions/ADR-0024-phone-session-and-biometric-unlock.md) (D5, D7, D9),
[ADR-0025](../../decisions/ADR-0025-links-and-redirects-from-outside.md) (review risks R2, R3),
[ADR-0026](../../decisions/ADR-0026-auth-screens-ui-only.md) (D4 and D5 since the owner asked for UI only).

| #   | Decision                                                                                                                                                                                                                                                                                                                                                    |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Schemas and password rules in `packages/contracts/src/auth.ts`: at least 15 and at most 128 characters, upper and lower case letters, a number and a symbol. `ReturnToSchema` refuses `//`, `/\`, schemes, control characters, anything under `/auth`, the same percent-encoded, and over 2048 characters. Auth endpoints are not in `contract` yet (#33).  |
| D2  | `@repo/auth`, consumed as source, with the entry points above. Lint keeps the tests' fake (`@repo/auth/testing`) out of every app and package that ships, and `@repo/auth/web` out of mobile.                                                                                                                                                               |
| D3  | Narrow ports: `SessionReader` (queries) and one gateway per family of commands, joined in `AuthGateway`. Expected failures are outcome unions. Shared functions turn them into an `AuthStep` or an `AccountResult`. Each app's `features/auth/application` binds the gateway; screens call it.                                                              |
| D4  | Until #41 every app wires the unconnected gateway: nobody is signed in, and every command says "Sign-in is not connected yet." The tests use a stateless fake from `@repo/auth/testing`: `fake.<base64url JSON>` tokens, a session record in the store, fixed test accounts, no delay unless a test asks. It replaced a mock in every build (ADR-0022).     |
| D5  | Web and admin: a cookie store of each app's own, read on the server with `getCookie`; until #41 only the tests' fake uses it. Mobile: `expo-secure-store` under `auth.session`. `createSessionState` serves `useSyncExternalStore`.                                                                                                                         |
| D6  | TanStack Start guards: the root `beforeLoad` reads the session on the server and again in the browser; each protected page's `beforeLoad` redirects to `/auth/login?returnTo=…` (a 307 on the server). Admin also checks the role and sends other accounts to `/auth/no-access`. An access table lists every route, and a test walks the router against it. |
| D7  | Expo Router: `src/app/account/_layout.tsx` returns a `<Redirect>` to sign in or to `/auth/unlock` with `returnTo`. `src/app/auth/_layout.tsx` sends a signed-in person on, except on `/auth/unlock` and on a link screen that carries its `token`.                                                                                                          |
| D8  | SEO: every admin page `noindex`, the `X-Robots-Tag` header, an empty sitemap, `robots.txt` open. Web `/auth/*`, `/account*`, `/terms`, `/privacy` are `noindex`; the web sitemap is `["/"]`. Pages whose address holds a token send no referrer.                                                                                                            |
| D9  | Biometric unlock with `expo-local-authentication` behind a `BiometricAuthenticator` port; the setting under `auth.biometric-unlock`; asked at launch and after every visit to the background, in front of the account screens only (owner's answer, 2026-12-31).                                                                                            |
| D10 | `AUTH_PROVIDERS` holds the six providers' logos as glyph data. Google, Microsoft and Facebook in their colours; Apple, GitHub and X in `currentColor`, from Remix Icon 4.9.0. The kits draw them through a structural `SvgGlyph`.                                                                                                                           |
| D11 | Web and admin mount `ThemeProvider` at the root; every auth page has the theme toggle, named for the theme it moves to. Mobile follows the system theme, with no toggle.                                                                                                                                                                                    |
| D12 | Forms on TanStack Form with `revalidateLogic()`: errors on send, then while typing; focus on the first invalid field; one command at a time. The strength meter comes from `passwordStrength()`.                                                                                                                                                            |
| D13 | Every outcome message is in `AUTH_MESSAGES`. None says whether an email is registered. English only.                                                                                                                                                                                                                                                        |
| D14 | Account screens. Web: `/account` (profile, delete) and `/account/security` (password, two-factor, passkeys, sign out everywhere). Admin: the same without delete. Mobile: `/account`, `/account/password`, `/account/two-factor`, `/account/passkeys`.                                                                                                      |
| D15 | The brand panel's glows, the brand tile's gradient and the mobile header's soft circles are the owner-approved exception from #26, recorded in the [project profile](../../../rules/project-profile.md#explicit-exceptions).                                                                                                                                |

## Tasks

| ID  | Unit                                                                                        | Issue           | Acceptance                                                        |
| --- | ------------------------------------------------------------------------------------------- | --------------- | ----------------------------------------------------------------- |
| U0  | Foundation: contracts, the seo flag, `@repo/auth` core, mock, context, cookie store, wiring | #26 #27 #29 #31 | Tests and typecheck pass, 100% coverage; lint bans fire on probes |
| U1  | Web kit pieces in `packages/ui`                                                             | #28 #29         | Tests with axe in light and dark, 100% coverage                   |
| U2  | Native kit pieces in `packages/ui-native`                                                   | #32             | Jest, 100% coverage                                               |
| U3a | Web sign-in forms in `packages/auth/src/web`                                                | #27 #28 #29 #31 | Tests with axe, 100% coverage                                     |
| U3b | Web account forms in `packages/auth/src/web`                                                | #30             | Tests with axe, 100% coverage                                     |
| U4  | Web app: routes, guards, return-to, account screens                                         | #28 #30         | jsdom and server-rendering tests pass, 100% coverage              |
| U5  | Admin app: noindex, guards, admin copy, invitation, showcase copy gate, account             | #28 #30 #31     | jsdom and server-rendering tests pass, 100% coverage              |
| U6b | Mobile runtime: dependencies, secure session, account screens, biometric unlock             | #30 #32         | Jest, 100% coverage                                               |
| U6a | Mobile auth screens                                                                         | #32             | Jest, 100% coverage                                               |
| R1  | Independent review and the fixes it led to                                                  | #26             | Each fix has a test that fails without it                         |
| E1  | Android emulator pass                                                                       | #32             | Recorded in the progress log                                      |
| U7  | Docs: decision records, this plan and progress, project profile, READMEs, guides            | #26             | Matches the code; links resolve                                   |
| G1  | Final gate: `pnpm ci:local`, pull request, pipeline                                         | #26             | `verify` is green                                                 |

Order: U0 first, with U1, U2 and the first admin commit beside it. Then U3a, U3b, U4, U5 and U6b; U6a after the secure
session. Then R1, E1, U7 and G1.

## Parallel work

All units worked in one worktree on `task/auth-ui`. Each committed only its own paths with `git commit -- <paths>`,
never pushed, and ran checks for its own packages. The coordinator owned the lockfile after U0's commits and the mobile
install, the root `vite.config.ts` after U0, rebases and the final checks.

## Questions settled on their defaults

| Question                                                           | Default taken                                                                                                   |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| Password composition (the unticked box in #26)                     | Upper and lower case, a number and a symbol                                                                     |
| Accept-invite screen                                               | Included                                                                                                        |
| Account screens on admin                                           | Yes, without deleting the account                                                                               |
| Theme toggle on mobile                                             | None; the app follows the system                                                                                |
| `ThemeProvider` at the root of web and admin                       | Yes; dark mode now applies to every page                                                                        |
| Biometric lock scope                                               | The account screens, at launch and after every visit to the background (owner's answer, 2026-12-31)             |
| Demo note                                                          | Shown while the mock was active; removed with it ([ADR-0026](../../decisions/ADR-0026-auth-screens-ui-only.md)) |
| "Open email app" on mobile                                         | Dropped: Android needs another dependency, and `mailto:` opens a new message                                    |
| Showcase code for signed-out visitors                              | Still visible; only the copy button needs sign-in (server protection is #42)                                    |
| Web auth, terms and privacy `noindex`; `/todos` out of the sitemap | Yes                                                                                                             |
| Provider button branding                                           | The approved mockup now; Google's and Apple's guidelines in #37                                                 |

## Changes after the plan

| Date       | Change                                                                                                                                                                                                                                                 | Why                                                                                           |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| 2026-12-31 | `AuthStep` gained `signIn` (after a reset or an expired challenge) and `linkExpired`; account commands throw `SignedOutError`, which the shared functions turn into `signedOut`                                                                        | States the plan's list did not cover                                                          |
| 2026-12-31 | Two generic web panels, `CheckEmailPanel` and `OpenLinkPanel`, in place of separate verify-email and magic-link panels                                                                                                                                 | Both pages need both                                                                          |
| 2026-12-31 | Web guards on each page rather than the `/auth` layout; `/auth` redirects to `/auth/login`                                                                                                                                                             | The link pages stay open to someone signed in                                                 |
| 2026-12-31 | Mobile account screens live in `src/features/auth/account/`; the route files re-export them. Mobile has one context of its own instead of `AuthGatewayProvider`                                                                                        | Thin routes; the phone needs the sensor and unlock state beside the gateway                   |
| 2026-12-31 | A persistent demo notice on every auth and account page, on web, admin and mobile (R1)                                                                                                                                                                 | Review: a mock that looks real                                                                |
| 2026-12-31 | An emailed link asks a signed-in person before it runs (R2); a provider's redirect must be https (R3)                                                                                                                                                  | Review; [ADR-0025](../../decisions/ADR-0025-links-and-redirects-from-outside.md)              |
| 2026-12-31 | Lint refuses `@repo/auth/react` and `context.auth` outside the application layer, infrastructure and the composition root (R4)                                                                                                                         | Review: nothing kept screens from the gateway                                                 |
| 2026-12-31 | A thrown sensor error shows the failed unlock state (R5). Unlock on return from the background was left to the owner (R6), who chose to ask again after every visit to the background (ADR-0024)                                                       | Review                                                                                        |
| 2026-12-31 | The password rules show as a checklist from the first render, unmet until met; the meter appears once something is typed (U1). The web two-factor code switch waits while a check runs (U2)                                                            | Review: rule 51 asks for constraints up front                                                 |
| 2026-12-31 | Title focus only after a move without a page load (B1); the mobile meter's colour follows its level (B2); mobile delete account parses its schema once (B3)                                                                                            | Review bugs                                                                                   |
| 2026-12-31 | No year in the brand panel's footer; `/auth/2fa` sends no referrer; the web demo link after registering keeps the typed name                                                                                                                           | Review nits                                                                                   |
| 2026-12-31 | No mock data in the apps: the unconnected gateway in every composition root, no demo notice or notes, and the mock moved to the test-only `@repo/auth/testing`. `test:ssr` checks the signed-in pages no more; jsdom tests cover them through the fake | Owner: "Just want pure UI only"; [ADR-0026](../../decisions/ADR-0026-auth-screens-ui-only.md) |
