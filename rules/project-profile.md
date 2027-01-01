# Project Profile

Facts and approved decisions for this repository. Where a toolkit rule names a different stack, this file wins.

## Product and repository

- Product purpose: starter template; no product domain yet
- Repository type: pnpm + Turborepo monorepo
- Primary applications: `apps/api`, `apps/web`, `apps/admin`, `apps/docs`, `apps/mobile`

## Runtime and package management

- Runtime: Node (`.node-version` 26, engines `>=24.11.0`)
- Package manager: pnpm 12.31.0
- Module system: ESM

## Technology choices

- Backend: NestJS 12 (port 4000); commands, queries and domain events on `@nestjs/cqrs` 12.2, chosen by the owner
- Web: TanStack Start, React, SSR (`apps/web` 3000, `apps/admin` 3001)
- Docs: Waku (3003, static)
- SolidJS: **placeholder only**. Its rules and skill stay available in case it is needed; nothing uses it.
- Next.js: not used. Its rules and skill do not apply.
- Mobile: Expo 58 with Uniwind; `expo-secure-store` keeps the session and `expo-local-authentication` asks for biometric
  unlock, both approved by the owner for #32
- Styling: Tailwind CSS v4
- UI kit: ReUI and shadcn on Base UI only; no Radix
- Icons: `lucide-react` on web (`packages/ui`, `packages/auth`, web, admin), `lucide-react-native` on mobile
- Database: PostgreSQL planned, **not connected**
- ORM: Prisma 8 (`contract.prisma`, `prisma contract emit`)
- Validation and contracts: Zod 4 (`packages/contracts`)
- Server state: TanStack Query 5 through `packages/query`; web and admin render it on the server, mobile stores it with
  AsyncStorage. URL state: TanStack Router `validateSearch` with Zod
- State management, queue, cache: no other library
- Toolchain: Vite+ 1.12.0 (`vp`) supplies Vite, Vitest, Oxlint and Oxfmt; Turborepo still runs the tasks
- Unit test runner: Vitest, run with `vp test`; `jest-expo` for `packages/ui-native` and `apps/mobile`
- E2E test runner: Vitest e2e config in `apps/api` only
- Server-rendering tests: `test/ssr` in web, admin and docs, run against the built apps

## Architecture decisions

- Style: DDD, hexagonal and selective CQRS when domain behaviour justifies them
- Bounded contexts: `todos`, in `apps/api/src/contexts/todos`, as domain, application, infrastructure and
  presentation layers with the module as composition root ([ADR-0019](../docs/decisions/ADR-0019-todos-context-ddd-hexagonal-cqrs.md)).
  A new context gets a `domain/` only when it has rules of its own (rule 55); the other layers stay
- Tenant model: none yet
- Clients: `@repo/query` depends on its ports, with adapters chosen where a client is made; each app's todos have an
  `application/` layer of queries and commands that the screens call, and no domain model
  ([ADR-0020](../docs/decisions/ADR-0020-clients-hexagon.md))
- Layering lint: `no-restricted-imports` blocks in the root `vite.config.ts` keep each layer of `apps/api/src/contexts/*`,
  the core of `@repo/query`, and the todos' screens and application layer in each app to their allowed imports
- Auth on the clients: UI only until #41. `@repo/auth` holds the ports, outcomes and shared steps; each app's
  `features/auth` has an `application/` layer the screens call and an `infrastructure/` folder that wires the
  local gateway: any email and password sign in as that address (as an admin in the admin app), and only what was
  typed is kept. No mock data ships, and a deployed build lets anyone sign in; the tests use the fake in
  `@repo/auth/testing` ([ADR-0021](../docs/decisions/ADR-0021-shared-auth-package.md),
  [ADR-0026](../docs/decisions/ADR-0026-auth-screens-ui-only.md), [ADR-0029](../docs/decisions/ADR-0029-local-sign-in-until-41.md)).
  Session stores: a cookie per app on web and admin (`web_session`, `admin_session`), secure storage on the phone
  ([ADR-0024](../docs/decisions/ADR-0024-phone-session-and-biometric-unlock.md))
- Auth lint: `@repo/auth/testing` nowhere in `apps/*/src` or `packages/*/src` (`TEST_ONLY_AUTH`);
  `@repo/auth/react` only in `features/auth/infrastructure`, in `features/auth/application` and in the composition
  root (`router.tsx`, `routes/__root.tsx`, mobile `src/app/_layout.tsx`); no `@repo/auth/web` on mobile; no `context.auth` in web and admin
  routes and screens (`no-restricted-properties`). `features/auth/application/**` is an allowlist: `./`, `@repo/auth`,
  `@repo/auth/react`, `@repo/contracts` and `react`
- Hermes lint: `toSorted`, `toReversed` and `toSpliced` are refused (`no-restricted-properties`) in code the phone runs:
  `apps/mobile/src`, and the `src` of `packages/{auth,contracts,query,ui-native}`. Hermes, the engine of Expo Go and the
  app, lacks them, and Jest on Node has them, so only a phone would show the crash. Copy the array and sort, reverse or
  splice the copy
- Authorization: none for users in the API yet; `/admin` endpoints need `ADMIN_API_KEY`, which the admin app's server
  adds to every request it forwards. On screen, admin pages other than the component showcase need the `admin` role;
  web's `/todos` and `/account*`, and mobile's `/account*`, need a session. Roles are `user` and `admin`
- Indexing: no admin page is indexed ([ADR-0023](../docs/decisions/ADR-0023-admin-noindex.md)); web's auth, account,
  terms and privacy pages are `noindex`
- Event contracts: the todo changes stream (Server-Sent Events) in `packages/contracts`
- API contract source: `packages/contracts`; every endpoint is defined there and clients reach it through
  `packages/query`, not with `fetch` of their own
- ADRs: `docs/decisions`, one per decision that is costly to change; its README is the index

## Frontend architecture (rule 60)

How rule 60's names map to this repository. Where they differ, the names here win (rule 60 §3).

- Web UI package: `packages/ui` (`@repo/ui`), which rule 60 calls `ui-web`. Native UI package: `packages/ui-native`
  (`@repo/ui-native`). Design tokens: `packages/tokens` (`@repo/tokens`)
- Contracts: `packages/contracts` (`@repo/contracts`), as rule 60 says
- API client: `packages/query` (`@repo/query`) is the data-access wrapper and fills rule 60's API-client role. Apps never
  import TanStack Query. A feature's queries and commands call `api.<resource>.<action>`, such as
  `api.todos.list.useQuery()`, and the keys come from the endpoint (`api.todos.pathKey()`), so a feature has no
  `*.query-keys.ts` ([ADR-0003](../docs/decisions/ADR-0003-hooks-on-the-endpoint.md))
- Feature folders: rule 60's `index.ts`, `<feature>-screen.tsx`, `components/`, `hooks/`, `models/` and `utils/`, plus
  `application/` in place of `api/`, and `infrastructure/` where a feature builds adapters. The layers are an approved
  exception ([ADR-0027](../docs/decisions/ADR-0027-frontend-features-keep-their-layers.md)); see "Explicit exceptions"
- Route URLs: sign-in pages stay under `/auth/…` (`src/routes/auth/` in TanStack Start, `src/app/auth/` in Expo Router).
  Route groups are used only where they do not change a URL; see "Explicit exceptions"
- Tests: rule 11's layout. Each unit test (`*.test.ts(x)`) of a front-end app or a package sits in a `__tests__/`
  folder beside the code it tests (`components/x.tsx`, `components/__tests__/x.test.tsx`). Route tests mirror the route
  tree in `src/__tests__/routes/` (TanStack Start) or `src/__tests__/app/` (Expo Router), because the routers read every
  file under `src/routes` and `src/app`. A test of a root-level file, such as `vite.config.ts`, sits in the
  workspace's `__tests__/`. A package's `test/` keeps only support files: setup, fakes, mocks, harnesses and fixtures;
  the tests of those support files sit beside them in `test/__tests__/`, and nowhere else in `test/`.
  The API's `*.spec.ts` and `test/*.e2e-spec.ts` and the built-server suites (`test/ssr/*.ssr.ts(x)`) keep their places.
  The visual-regression suites (Playwright, `*.visual.ts`) sit only in `apps/admin/test/visual/`, nested or not, with
  their baselines in its `__screenshots__/`; Playwright collects nothing else. The benchmarks (Vitest bench,
  `*.bench.ts(x)`) sit where unit tests do, in a `__tests__/` folder beside the code they measure; `pnpm bench`
  collects them there, and `pnpm test` and the coverage run never do. `pnpm architecture` refuses a test or a
  benchmark anywhere else
- UI kit components: a component of `@repo/ui` is a file in `src/components/`, or a folder with an `index.ts` and its
  own explicit `exports` entry, such as `@repo/ui/components/data-table`
  ([ADR-0049](../docs/decisions/ADR-0049-nested-component-folders.md)).
  The data grid's domain is `packages/ui-kit-logic/src/data-grid/` (DDD, CQRS and ports;
  [ADR-0034](../docs/decisions/ADR-0034-data-grid-ports.md)). Its two web components are `DataTable` and `Spreadsheet`
  ([ADR-0031](../docs/decisions/ADR-0031-data-grid-components.md)); the old ones were removed in #51
- Choices on the web (rule 07): `@repo/ui`'s `Select`, or its `Combobox` for long or searchable lists. `NativeSelect`
  stays in the kit as a component, but no kit component, example or app screen uses it, nor a bare `<select>`
- Guardrails: the rule 60 §20 checks run in `pnpm check` (so in `pnpm ci:local`) and in CI's `checks` job, which the
  required `verify` job needs. `pnpm lint` refuses the forbidden imports (packages importing apps, Prisma or the API in
  a frontend, Node-only modules in client code, web and native kits crossing) and import cycles, through the
  `restrictImports(...)` sets in `vite.config.ts`. They also keep `@repo/ui` from fetching or routing, and the data
  grid's domain free of React (`UI_HAS_NO_DATA_ACCESS`, `DOMAIN_IS_FRAMEWORK_FREE`). `pnpm architecture` checks the
  rest: imports into a feature only
  through its `index.ts`, no copy of a `@repo/contracts` schema in an app, route trees as TanStack Router generates them,
  and each workspace's `repo.runtimes`, and (rule 11) that every test sits in a `__tests__/` folder.
  `pnpm generate:feature <name> --app web|admin|mobile [--dry-run]` scaffolds a feature's screen, entry and test, the
  test in the feature's `__tests__/`

## Approved decisions

| Decision | Detail |
|---|---|
| Strict typing everywhere | Includes vendored ReUI and shadcn code and the examples |
| Updating vendored code | Conflicts with upstream changes are resolved by an AI coding agent |
| Coverage | 100% statements, branches, functions and lines |
| Delivery | One GitHub issue, one worktree and one pull request per meaningful change; a human merges |
| Soft delete | Compulsory for business records |
| Date and time | Every instant is epoch milliseconds in data, state, contracts and the database (`Int8Number`); it becomes text only where it is shown, or where a web standard requires ISO 8601 |
| CI | GitHub Actions, required on `main`; Docker is deferred |
| Vite+ scope | Turborepo stays, because `vp run` does not read its configuration. `apps/api` builds with the Nest CLI and SWC, `apps/docs` with the Waku CLI, `apps/mobile` with Expo (Metro), and native tests stay on Jest |
| Vite+ versions | Exact, in the `pnpm-workspace.yaml` catalog; `vite-plus`, its `vite` alias, `vitest` and `@vitest/coverage-v8` move together |

## Commands

- Install: `pnpm install --frozen-lockfile`
- Lint and format settings: the root `vite.config.ts` (there are no `.oxlintrc.json` or `.oxfmtrc.json` files)
- Format check: `pnpm format:check`
- Lint: `pnpm lint`
- Type check: `pnpm typecheck`
- Unit tests: `pnpm test`
- Server-rendering tests: `pnpm test:ssr`
- Stop the dev servers: `pnpm run pkill`
- Build: `pnpm build`
- Local CI: `pnpm ci:local` (the same checks as `.github/workflows/ci.yml`, which splits the tests over parallel jobs
  that report into `verify`)
- Strict check: `pnpm strict` (tighten with `pnpm strict:update`)
- Coverage command: `pnpm coverage`
- Vendored UI update: `pnpm upstream:update` (see `packages/ui/README.md`)
- Skill validation: `pnpm skills`

## Important paths

- Applications: `apps/*`
- Packages: `packages/{auth,ui,ui-native,showcase-generator,contracts,query,database,seo,quality-gates,ui-kit-logic,upstream-sync,tokens,typescript-config}`
- Auth shared by the apps: `packages/auth`, consumed as source. Entry points: `@repo/auth` (ports, outcomes, application
  functions, messages, providers; no React, DOM or React Native), `@repo/auth/react` (the gateway's context),
  `@repo/auth/web/*` (the forms of web and admin, and `cookie-session-store`), `@repo/auth/testing` (the tests' fake gateway).
  It runs in the browsers and on the phone; `repo.entries` of its `package.json` records that `./web/*` runs only in a
  browser and on the server, with `@repo/ui` and `lucide-react`, and the lint refuses the DOM outside `src/web`
- Auth schemas and password rules: `packages/contracts/src/auth.ts`
- Each app's auth: `apps/*/src/features/auth`; routes in `apps/{web,admin}/src/routes/{auth,account}` and
  `apps/mobile/src/app/{auth,account}`
- Shared contracts: `packages/contracts`
- API client, offline queue and web proxy: `packages/query`
- Rules and values shared by the web and native UI kits: `packages/ui-kit-logic`
- Database schema: `packages/database/src/prisma/contract.prisma`
- UI primitives: `packages/ui/src/components`
- UI tests: `packages/ui/src/**/__tests__` beside the components (rule 11); shared helpers in `packages/ui/test`
- Native UI primitives: `packages/ui-native/src/components`
- Component showcases: `apps/admin/src/features/showcase`, `apps/mobile/src/features/showcase` (generated modules are
  committed; rebuild with `pnpm --filter <app> showcase`)
- Design tokens: `packages/tokens` (generated CSS and icons; web surfaces import `@repo/ui/theme.css`)

## Known gaps (not yet compliant)

Recorded on 2026-12-27. Plan: [strict and covered](../docs/initiatives/strict-and-covered/IMPLEMENTATION-PLAN.md).

- UI behaviour is verified in jsdom and Jest; pages are only load-checked in a real browser, and mobile has no device run.
- `react/incompatible-library` is off for the two files that call `useVirtualizer`.
- Soft-delete fields are missing from the starter `User` and `Post` models.

The baselines in `quality/` are empty: any strict violation or uncovered line, branch or function fails CI.

## Explicit exceptions

- Rule: `13-ci-cd-and-quality-gates.md` asks for an approving review on `main`.
- Reason: the repository has one maintainer.
- Scope: `main` requires a pull request and the `verify` check, but no approval.
- Risk: changes merge without a second reviewer.
- Approved by: repository owner, 2026-12-26. Review when a second maintainer joins.

- Rule: lint rule `react/iframe-missing-sandbox`.
- Reason: Chrome's PDF viewer does not run in a sandboxed frame. In Chrome 159 the frame stayed blank with every
  `sandbox` value tried, including `allow-scripts allow-same-origin`.
- Scope: off for `packages/ui/src/components/pdf-viewer.tsx` only.
- Risk: the viewer accepts only `http`, `https`, `blob` and relative addresses, but a same-origin HTML page passed as a
  PDF would run as that origin. Pass it only addresses the app's own API issued.
- Approved by: repository owner, 2026-12-28.

- Rule: `38-design-rules.md`: no gradients, and no glow or bloom.
- Reason: the auth mockups approved in #26 use a brand panel with soft glows and a gradient brand tile.
- Scope: the brand panel's two glows in `packages/ui/src/components/auth-layout.tsx`; the gradient `tile` of
  `packages/ui/src/components/brand-mark.tsx`, which shows in that panel and above the form on narrow screens; and the
  soft circles and outlined square of the mobile header in `packages/ui-native/src/components/auth-sheet.tsx`. The
  mobile tile is flat. Nothing else.
- Risk: the decoration spreads to other screens. It is decorative, hidden from screen readers, and does not move.
- Approved by: repository owner, in #26 ("an approved exception to the no-gradient, no-glow design rule, for this panel
  only"), 2026-12-30. #26 names the panel; the tile and the mobile header follow its mockups.

- Rule: `60-frontend-architecture-and-folder-structure.md` §2.2 and §18: a frontend feature does not copy the backend's
  `domain/`, `application/` and `infrastructure/` layers by default.
- Reason: the owner wants the clients built like the API, and the lint allowlist of `application/` keeps the screens off
  `@repo/query` ([ADR-0027](../docs/decisions/ADR-0027-frontend-features-keep-their-layers.md)).
- Scope: every feature of web, admin and mobile may have `application/` and `infrastructure/`; there is no `domain/` on
  the clients. The rest of rule 60 applies.
- Risk: a small feature has more folders than rule 60 would give it.
- Approved by: repository owner, 2026-12-31.

- Rule: `60-frontend-architecture-and-folder-structure.md` §4, §5 and §23 show the sign-in routes in a route group
  (`routes/_auth/login.tsx`, `app/(auth)/login.tsx`), which serves them at `/login`.
- Reason: the owner asked for every sign-in page under `/auth/…`, such as `/auth/login` and `/auth/register`.
- Scope: `src/routes/auth/` in TanStack Start and `src/app/auth/` in Expo Router. A route group is used only where it
  does not change a URL ([ADR-0028](../docs/decisions/ADR-0028-auth-structure-under-rule-60.md)).
- Risk: none known; rule 60 §3 lets the repository's approved names win.
- Approved by: repository owner, 2026-12-31.

- Rule: `60-frontend-architecture-and-folder-structure.md` §23 and `07-ui-system.md`: do not create `packages/auth/web`
  only to move screens out of an app, and keep UI kits generic.
- Reason: `@repo/auth` is a capability package, not a UI kit. Its `./web/*` entry holds the forms that web and admin
  both render; the screens, headings and layout stay in each app
  ([ADR-0028](../docs/decisions/ADR-0028-auth-structure-under-rule-60.md)).
- Scope: `packages/auth/src/web`. `repo.entries` records that it runs only in a browser and on the server, and lint
  keeps the DOM out of the rest of the package and `@repo/auth/web` out of mobile.
- Risk: the package holds code for two runtimes.
- Approved by: repository owner, 2026-12-31.
