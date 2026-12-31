# ADR-0021: The auth screens share `@repo/auth`, and each app's `features/auth` is layered

- **Status:** Accepted (accepted 2026-12-31). Its mock is replaced by [ADR-0026](ADR-0026-auth-screens-ui-only.md):
  `@repo/auth/mock` is now the test-only `@repo/auth/testing`, and the composition roots wire the unconnected gateway,
  which [ADR-0029](ADR-0029-local-sign-in-until-41.md) replaces with the local gateway.
  Its navigator ports are dropped by [ADR-0028](ADR-0028-auth-structure-under-rule-60.md), which also gives each
  `features/auth` rule 60's folders.
- **Decided by:** Owner: the same form components in web, admin and mobile, with their own headings and layout per app
  (#26). The package, its entry points and the layers were proposed by the implementing agent in the plan; the owner
  did not choose them separately.
- **Related:** [ADR-0015](ADR-0015-todos-in-each-app.md), [ADR-0020](ADR-0020-clients-hexagon.md),
  [ADR-0022](ADR-0022-mock-sign-in-until-41.md), [ADR-0026](ADR-0026-auth-screens-ui-only.md)
- **Source:** [#26](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/26),
  [#27](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/27), the
  [plan](../initiatives/auth-ui/IMPLEMENTATION-PLAN.md) (D1 to D3, review risk R4), rule
  [54](../../rules/01-architecture-and-domain-modeling/54-hexagonal-architecture-and-dependency-boundaries.md)

## Context

Web, admin and mobile all need sign-in, registration, recovery, two-factor and account screens. The password rules, the
messages and what happens after each answer must be the same everywhere: a difference between apps would be a bug, such
as one app saying that an email is not registered. The API has no auth endpoints yet (#33), so the screens need an
interface that a mock can fill now and the API later.

[ADR-0015](ADR-0015-todos-in-each-app.md) chose a copy of the todos in each app, and said to look again when "a real
feature needs the same rules in two apps, and a difference between them would be a mistake". Auth is that case.

## Options

| Option                                                         | For                                                                | Against                                                                                |
| -------------------------------------------------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| **`@repo/auth`: ports, outcomes, steps, a mock and web forms** | One place for the rules of every screen; each app keeps its layout | One more package; the web forms and the core are in one package                        |
| Forms written in each app, as the todos are                    | Each app reads alone                                               | Three copies of the steps and messages, which would drift                              |
| Forms in `packages/ui`                                         | Beside the other components                                        | The kit would depend on the contracts and the gateway; it holds no data or logic today |
| A subpath of `@repo/query`, or a separate `auth-web` package   | Fewer packages, or a smaller one                                   | A mock is not transport; `auth-web` would be a package for one pair of apps            |

## Decision

`packages/auth` is consumed as source, like `@repo/ui`. Its entry points:

| Import             | Holds                                                                                                                                                                       | No                          |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| `@repo/auth`       | The ports, the outcome unions, the application functions, `AuthStep` placement, `AUTH_MESSAGES`, `safeReturnTo`, `passwordStrength`, `createSessionState`, `AUTH_PROVIDERS` | React, DOM or React Native  |
| `@repo/auth/react` | `AuthGatewayProvider` and `useAuthGateway`                                                                                                                                  |                             |
| `@repo/auth/web/*` | The React DOM forms of web and admin, and `cookie-session-store`                                                                                                            | A router, a heading, a page |
| `@repo/auth/mock`  | The mock gateway and its demo data ([ADR-0022](ADR-0022-mock-sign-in-until-41.md))                                                                                          |                             |

The schemas and password rules are in `packages/contracts/src/auth.ts`, so that #33 validates with the same ones. The
layout pieces with no auth logic are kit components: `auth-layout`, `brand-mark`, `provider-logo`, `provider-buttons`,
`password-field` and `theme-toggle-button` in `packages/ui`, and `auth-sheet`, `brand-mark`, `provider-logo` and
`provider-buttons` in `packages/ui-native`. The kits take the provider logos as a structural `SvgGlyph`, so they do not
depend on `@repo/auth`. The phone builds its own forms from `@repo/ui-native`.

Each app's `features/auth` is layered as its todos are ([ADR-0020](ADR-0020-clients-hexagon.md)):

```text
routes (web, admin: routes/auth, routes/account; mobile: src/app/auth, src/app/account)
        │   guards in beforeLoad or a layout, heads, the page's headings and layout
        ▼
features/auth                index.ts, the *-screen.tsx files, components/, hooks/ (the router's side), models/, utils/
        │
        ▼
features/auth/application    access.ts (who may open a page), auth-commands.ts, account-commands.ts, auth-queries.ts,
        │                    auth-steps.ts (web, admin: where each AuthStep leads); mobile adds the unlock state
        ▼
@repo/auth                   ports, outcomes, application functions, messages
        ▲
features/auth/infrastructure auth-gateway.ts (web, admin) or auth-runtime.ts (mobile): the one place that chooses the
                             mock and, on the phone, the Expo modules
```

- **Screens never reach the gateway.** They call a command or a query of the application layer, which binds the
  gateway. The application layer says where a step leads, as data (`AuthPlace`), and a hook in `hooks/` moves there
  with the router. Until [ADR-0028](ADR-0028-auth-structure-under-rule-60.md) navigation came in through ports
  (`AuthNavigator`, `AccountNavigator`); rule 60 counts a port that only wraps the router as a red flag, and the owner
  dropped them on 2026-12-31.
- **Expected failures are outcomes.** A wrong password is `{ kind: "invalidCredentials" }`. The shared functions turn
  outcomes into an `AuthStep` (`go`, `twoFactor`, `verifyEmail`, `checkEmail`, `signIn`, `linkExpired`, `redirect`,
  `error`) or an `AccountResult` (`done`, `error`, `signedOut`). Only an unreachable server (`AuthUnavailableError`) and a
  session that ended under a screen (`SignedOutError`) throw, and the functions turn both into results.
- **No domain model on the clients.** The rules of an account are #33's. The contracts' schemas check input for
  usability only.
- **The phone has one context of its own.** `application/auth-runtime-provider.tsx` holds the gateway, the session state,
  the demo data, the sensor and the unlock state together, so mobile does not use `AuthGatewayProvider`.

Lint rules in `vite.config.ts` hold it:

| Files                                                                                    | Rule                                                                                                  |
| ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `apps/*/src/**`                                                                          | No `@repo/auth/mock` and no `@repo/auth/react`                                                        |
| `apps/mobile/src/**`                                                                     | Also no `@repo/auth/web`                                                                              |
| `apps/{web,admin}/src/features/auth/infrastructure/**`                                   | May import both                                                                                       |
| `apps/mobile/src/features/auth/infrastructure/**`, `apps/mobile/src/runtime/**`          | May import both; still no `@repo/auth/web`                                                            |
| `apps/{web,admin}/src/{router.tsx,routes/__root.tsx}`, `apps/mobile/src/app/_layout.tsx` | May import `@repo/auth/react`; still no mock                                                          |
| `apps/{web,admin}/src/**`, except application, infrastructure, router and root           | No `context.auth` (`no-restricted-properties`): a route hands `context` to an application query       |
| `apps/{web,admin,mobile}/src/features/auth/application/**`                               | Allowlist: its own files (`./`), `@repo/auth`, `@repo/auth/react`, `@repo/contracts` and `react` (R4) |

R4 is the review finding that screens could reach the gateway; the `@repo/auth/react` ban and the `context.auth` rule
were added for it. The allowlist refuses a router, a UI kit, a toast, an Expo module and the mock in the application
layer, as the todos' allowlist does.

## What changed in the older records

[ADR-0015](ADR-0015-todos-in-each-app.md) still holds for the todos: they stay in each app. Auth is shared because its
"look at this again" case applies, not because the todos' decision changed. [ADR-0020](ADR-0020-clients-hexagon.md)
says that only the todos have an application layer and that lint names `features/todos`; `features/auth` now has one
too, with lint globs of its own.

## Why

- A message, a step or a password rule is written once, so the apps cannot disagree.
- #41 changes `infrastructure/` and nothing that calls it.
- Each app still chooses its headings, its layout and where each step leads.

## Consequences

- **Good:** a screen or route that imports `@repo/auth/react` or the mock, or reads `context.auth`, fails `pnpm lint`.
- **Good:** the forms are tested once, in `packages/auth/src/web/__tests__`, with axe, and each app tests its routes.
- **Bad:** the web forms and the runtime-neutral core share a package. Mobile must never import `@repo/auth/web/*`; lint
  refuses it.
- **Bad:** the mobile forms are a second set, built on `@repo/ui-native`, with their own copy of the field labels. Only
  the outcome messages are shared, in `AUTH_MESSAGES`.
- **Bad: lint does not see everything.**
  - The `context.auth` rule matches only an object named `context`. `Route.useRouteContext().auth`,
    `select: (c) => c.auth` and `({ context: { auth } })` get past it. No screen does this today; a reviewer has to look.
  - A later lint block replaces an earlier one for the same files, so the todos' blocks replace the auth bans for
    `features/todos/**`. The todos' application layer still refuses the mock through its own allowlist; its screens do
    not.
  - Lint covers `apps/*/src` only. Other packages and app tests are not checked.
  - No rule keeps an Expo module out of a mobile screen; only the application layer's allowlist refuses one.

## Look at this again when

- The mobile and web forms drift in a way users notice: move the field labels into the core.
- A second feature needs a gateway: give it its own package or folder, and its own lint globs.
- oxlint gains `no-restricted-syntax`: match the router context's `auth` however it is reached.
