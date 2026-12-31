# ADR-0028: The auth features under rule 60: /auth URLs, no navigation ports, shared web forms

- **Status:** Accepted (accepted 2026-12-31)
- **Decided by:** Owner, on 2026-12-31 when rule 60 came in with the v14 rulebook: the auth pages keep their `/auth/…`
  and `/account…` URLs, the navigation ports go, `@repo/auth/web` stays the shared forms package of web and admin, and
  the auth features keep their layers under [ADR-0027](ADR-0027-frontend-features-keep-their-layers.md). The implementing
  agent chose the folder layout below, kept or dropped each navigation function as the "Navigation" table says, and
  kept the account pages in the auth feature. The owner did not choose those separately.
- **Related:** [ADR-0021](ADR-0021-shared-auth-package.md), [ADR-0025](ADR-0025-links-and-redirects-from-outside.md),
  [ADR-0026](ADR-0026-auth-screens-ui-only.md), [ADR-0027](ADR-0027-frontend-features-keep-their-layers.md)
- **Source:** [#26](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/26),
  [#27](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/27),
  [#28](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/28),
  [#31](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/31),
  [#32](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/32),
  [#50](https://github.com/patelzz007/tanstack-nest-expo-starter/pull/50), rule
  [60](../../rules/02-platforms-and-technical-stack/60-frontend-architecture-and-folder-structure.md) §4, §5, §18, §19,
  §20.1, §23 and §24, rule [07](../../rules/02-platforms-and-technical-stack/07-ui-system.md)

## Context

The auth screens of #50 were built before rule 60. Rule 60 differs from them in four places:

- Its example serves the sign-in pages from a route group (`routes/_auth/login.tsx`, `app/(auth)/login.tsx`), at
  `/login`. The owner had asked for every sign-in page under `/auth/…`.
- It names "a navigation service wrapping router methods" as a red flag (§18, §19). Web and admin had two such ports,
  `AuthNavigator` (`open`, `leave`) and `AccountNavigator` (`refresh`, `signIn` or `open`), which the application layer
  took and a hook filled with TanStack Router.
- It says not to create `packages/auth/web` only to move screens out of an app (§23). `@repo/auth/web` holds the forms
  that web and admin both render.
- Each feature needs a public `index.ts`, `*-screen.tsx` files, and `components/`, `hooks/`, `models/` and `utils/` where
  real files go (§20.1 check 4). The auth features had their screens in the route files, their parts loose at the
  feature's root (web, admin) or under `forms/` and `account/` (mobile), and other code imported them deeply.

## Options

| Question          | Options                                                              | Chosen                                                   |
| ----------------- | -------------------------------------------------------------------- | -------------------------------------------------------- |
| URLs              | Rule 60's route groups (`/login`); keep `/auth/…`                    | **Keep `/auth/…` and `/account…`** (owner)               |
| Navigation ports  | Keep them; drop them and call the router                             | **Drop them** (owner); judged per function below (agent) |
| Shared web forms  | Move the forms back into each app; keep `@repo/auth/web`             | **Keep `@repo/auth/web`** (owner)                        |
| Layers            | Rule 60's default feature; keep `application/` and `infrastructure/` | **Keep them**, under ADR-0027 (owner)                    |
| The account pages | A `features/account`; keep them in `features/auth`                   | **Keep them in `features/auth`** (agent)                 |

## Decision

**URLs.** The sign-in pages stay under `/auth/…` (`/auth/login`, `/auth/register`, `/auth/2fa`, …) and the account
pages under `/account…`, in `src/routes/auth/` and `src/routes/account/` of web and admin and `src/app/auth/` and
`src/app/account/` of mobile. A route group is used only where it does not change a URL. Rule 60 §3 lets the
repository's approved names win.

**No navigation ports.** The application layer decides where a step leads and returns it as data, and a hook beside the
screens moves there with the router. Each function was judged on whether it does work beyond the router:

| App        | Function                                                     | Kept or dropped                           | Why                                                                                                                                      |
| ---------- | ------------------------------------------------------------ | ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| web, admin | `AuthNavigator` `{ open, leave }`, `goTo(navigator, place)`  | Dropped                                   | It only renamed `navigate({ href, replace })` and `window.location.assign`                                                               |
| web, admin | `useFollowStep(navigator, …)` in `application/`              | Moved to `hooks/`, no port                | Following a step is the router's job; it now calls `useGoTo`                                                                             |
| web, admin | `placeAfter`, `hrefOf`, `whenEmailSent`, `whenLinkExpired`   | Kept in `application/`                    | Pure decisions: which page a step leads to, carrying `returnTo`                                                                          |
| web, admin | `placeAfterStaying`, `signInAgain` (new)                     | Added to `application/`                   | What "stay signed in" and a session that ended lead to, as data, so the account pages and the link pages need no port                    |
| web, admin | `useGoTo` (new, `hooks/use-follow-step.ts`)                  | Added                                     | Turns a place into one router call: replace the form's page and leave its message in history state, or load another site in full         |
| admin      | `staySignedIn(navigator, returnTo)`                          | Replaced by `placeAfterStaying(returnTo)` | It returned a callback that called the port; the place is now data, and the screen hands it to `useGoTo`                                 |
| admin      | `useSignOut(returnTo, navigator)`                            | Kept, takes `goTo`                        | It keeps the command's pending and error state in the application layer; it now hands `signInAgain(...)` to the screen's `useGoTo`       |
| web, admin | `useAuthNotice`                                              | Kept                                      | Reads the message only once hydrated, so the server's HTML and the first render agree                                                    |
| web, admin | `AccountNavigator`, `accountOutcomes(navigator, here)`       | Dropped                                   | `refresh` was `router.invalidate()`; `signIn` was a navigation. `hooks/use-account-outcomes.ts` calls both itself                        |
| mobile     | `useAuthNavigation().destination`                            | Kept                                      | Checks `returnTo` (`returnToOrHome`) once for every move                                                                                 |
| mobile     | `useAuthNavigation().leave`                                  | Kept                                      | Removes stale auth stacks from the app's stack before `dismissTo`, so Back never returns to a sign-in screen                             |
| mobile     | `useAuthNavigation().open`, `.swap`                          | Kept                                      | They carry `returnTo` onto every auth screen and take only typed auth paths; without them each screen would have to remember to carry it |
| mobile     | `useAuthNavigation().follow`                                 | Kept                                      | Maps each step to its screen, the provider's page or the destination                                                                     |
| all        | `APP_SCREENS`, `isAppPath`, `returnToOrHome`, `safeReturnTo` | Kept                                      | The returnTo safety check ([ADR-0025](ADR-0025-links-and-redirects-from-outside.md))                                                     |

Mobile's `useAuthNavigation` is not a port: the application layer never takes it, and nothing else fills it. It moves to
`hooks/use-auth-navigation.ts`.

**`@repo/auth/web` stays**, as the approved exception to rule 60 §23 and rule 07. `@repo/auth` is a capability package:
the ports, outcomes, steps and messages that all three apps use, with the forms that web and admin both render. The
screens, headings and layout stay in each app. `repo.entries` of its `package.json` records that `./web/*` runs only in
a browser and on the server, and the lint keeps the DOM out of the rest of the package and `@repo/auth/web` out of
mobile.

**The layers stay**, as [ADR-0027](ADR-0027-frontend-features-keep-their-layers.md) says, with the allowlist of
`application/` (`./`, `@repo/auth`, `@repo/auth/react`, `@repo/contracts`, `react`).

**The account pages stay in `features/auth`.** They share its application layer, its gateway, its session queries and
[ADR-0021](ADR-0021-shared-auth-package.md). A separate `features/account` would make auth's `index.ts` expose its
application layer to another feature, which rule 60 forbids.

**The folders.** Each app's auth feature has:

```text
apps/*/src/features/auth/
  index.ts                     what routes, the root route or layout, the router and other features import
  *-screen.tsx                 one per page; a route reads its search, params, context and loader, and renders it
  components/                  the frames, the shared parts of the pages; mobile's forms and its auth and account stacks
  hooks/                       useGoTo, useFollowStep, useAccountOutcomes (web, admin); useAuthNavigation and the forms' hooks (mobile)
  models/                      the search or params schemas
  utils/                       the route guards (web, admin)
  application/                 who may open what, the commands, the queries, where each step leads
  infrastructure/              the one place that names the gateway or an Expo module
```

The routes are thin: web and admin routes keep their search schema, guard, head and loader and render a screen; mobile
route files re-export a screen, and its two layouts re-export the auth and account stacks. Tests sit in a `__tests__/`
folder beside the code they test (rule 11), and the tests that drive the router mirror the route tree in
`src/__tests__/routes` or `src/__tests__/app`.

## What changed in the older records

- [ADR-0021](ADR-0021-shared-auth-package.md): navigation no longer comes in through `AuthNavigator` and
  `AccountNavigator`. `use-auth-navigator.ts` and `use-account-navigator.ts` are now `hooks/use-follow-step.ts` and
  `hooks/use-account-outcomes.ts`. Its layer diagram's "features/auth: screens" row is now the `*-screen.tsx` files,
  `components/` and `hooks/`, behind `index.ts`.
- [ADR-0027](ADR-0027-frontend-features-keep-their-layers.md) is unchanged; the auth features follow its folder list.

## Consequences

- **Good:** `pnpm architecture` check 4 holds every auth feature: nothing outside it imports past its `index.ts`.
- **Good:** a reader finds each page's screen by name, and the routes show only what the URL carries.
- **Good:** no layer only renames the router; the application layer returns where to go as data, which tests check
  without a router.
- **Bad:** `/auth/login` differs from rule 60's example, so the project profile names this record.
- **Bad:** `@repo/auth` holds code for two runtimes; `repo.entries` and the lint have to keep them apart.
- **Bad:** the account pages make the auth feature large: nine pages on web, ten on admin, fourteen on mobile.

## Look at this again when

- A route group is wanted for a layout: use one only where it does not change a URL.
- A third app renders the web forms, or only one does: move the forms into that app.
- The account pages get a backend area of their own, apart from sign-in: then a `features/account` may pay for itself.
