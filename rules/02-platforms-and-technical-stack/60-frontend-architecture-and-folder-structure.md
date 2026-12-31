# 60 — Frontend Architecture, Folder Structure & Guardrails

> **Status:** Mandatory frontend architecture standard for React-based web applications and Expo / React Native applications in this monorepo.
>
> **Primary audience:** Junior engineers and coding agents. Follow the defaults unless an approved ADR or a concrete runtime constraint requires a documented exception.
>
> **Related rules:** `01-repository-architecture.md`, `50-agent-friendly-turborepo-ddd-cqrs-multitenancy-architecture.md`, `54-hexagonal-architecture-and-dependency-boundaries.md`, `55-domain-driven-design-and-hexagonal-integration.md`, `05-contracts-zod-api.md`, `06-tanstack-state-forms-tables.md`, `07-ui-system.md`, `57-tanstack-start-and-ecosystem.md`, `04-mobile-expo.md`, `11-testing-vitest.md`, `34-anti-slop-code-audit.md`, and `35-anti-slop-design-audit.md`.

---

## 1. Purpose: make the right place obvious

The frontend must be organised so a new developer can answer these questions without guessing:

1. Where does a URL or navigation entry belong?
2. Where does a user-facing business capability belong?
3. Where does a reusable visual component belong?
4. Where does an API request or TanStack Query definition belong?
5. Where does a shared API schema belong?
6. Where does app-wide configuration or provider wiring belong?
7. When is a workspace package justified?
8. Which imports are forbidden?

The default answer is a **feature-oriented frontend with pragmatic internal layering**.

Do not copy the backend's complete DDD + CQRS + Hexagonal folder structure into the frontend. The backend owns authoritative business rules and use cases. The frontend owns navigation, presentation, user interaction, client-side orchestration, and transport integration. Apply separation of concerns and dependency inversion where useful, but do not manufacture domain/application/infrastructure layers for a simple screen.

### 1.1 Core mental model

| Area | Responsibility | Simple question answered |
|---|---|---|
| Routes | URL and navigation composition | How does the user get here? |
| Features | User-facing capability and workflow | What can the user do? |
| Components | Visual building blocks | What does the user see? |
| Data access | API calls, queries, mutations and cache policy | Where does this data come from? |
| Providers / integrations | Application-wide library wiring | How is this runtime configured? |
| Shared packages | Reusable, owned cross-app capabilities | What is genuinely shared? |
| Contracts | Shared Zod API and transport schemas | What data crosses a boundary? |

### 1.2 Non-negotiable principles

- **Feature ownership first:** feature-specific code lives with its feature.
- **Routes compose; features implement:** route files stay thin and delegate to feature entry points.
- **Shared by evidence, not hope:** do not extract code because it might be reused someday.
- **Zod contract authority:** all shared API request/response schemas live in `@repo/contracts`.
- **No Prisma in frontend:** Prisma is backend persistence infrastructure, never a frontend contract source.
- **No duplicated server state:** TanStack Query owns remote/server state; client stores own genuinely client-owned state.
- **Public APIs are intentional:** cross-feature imports use documented public entry points.
- **Progressive complexity:** add folders and abstractions only when real code and a real boundary require them.
- **Framework conventions win at framework boundaries:** TanStack Start and Expo Router have different route conventions; do not flatten those differences into a fake universal router structure.

---

## 2. Architecture scope and relationship to backend DDD

### 2.1 Backend and frontend have different jobs

The backend uses DDD, CQRS and Hexagonal Architecture to protect domain behaviour and application workflows. The frontend does not become a second domain model merely because it displays domain data.

| Concern | Backend owner | Frontend responsibility |
|---|---|---|
| Business invariants | Domain | Display validation feedback; never become authoritative |
| Authorization | Backend policy and enforcement | Hide/disable affordances for UX; never trust client checks |
| API request/response shape | `@repo/contracts` Zod schemas | Import and consume the same schemas/types |
| Persistence model | Prisma/PostgreSQL | Must not know or import it |
| Navigation | Not backend-owned | App router and route modules |
| Server state/cache | Backend is source of truth | TanStack Query cache and invalidation |
| Temporary UI state | Not generally backend-owned | Local state or focused client store |
| Form interaction | API/domain ultimately validate | Form state, UX validation, field errors |

### 2.2 Do not mechanically reproduce backend layers

**DO:** create a `features/users/api/` directory when a user feature owns query and mutation definitions.

**DO:** create a feature-specific workflow module when a multi-step UI workflow genuinely requires orchestration.

**DO:** introduce a platform adapter around browser/native APIs when it isolates an actual runtime boundary.

**DON'T:** create `domain/`, `application/`, `infrastructure/`, `ports/`, `repositories/`, and `services/` in every frontend feature by default.

**DON'T:** create interfaces for every function or wrap every API call in a repository class without a concrete substitution, policy, or testing need.

**DON'T:** move backend business rules into frontend hooks or form schemas.

---

## 3. Canonical monorepo boundaries

Use the following as the default conceptual topology. The repository's actual approved app names and package names take precedence; do not rename existing apps merely to match this example.

```text
repo/
├── apps/
│   ├── api/                         # NestJS; backend composition root
│   ├── web/                         # TanStack Start web application
│   ├── admin/                       # TanStack Start admin application, if present
│   └── mobile/                      # Expo application
│
├── packages/
│   ├── contracts/                   # @repo/contracts; shared Zod schemas/types
│   ├── api-client/                  # Typed transport client, if shared by apps
│   ├── auth/                        # Only genuinely shared auth capabilities
│   ├── ui-web/                      # Reusable web UI primitives/components
│   ├── ui-native/                   # Reusable native UI primitives/components
│   ├── design-tokens/               # Platform-neutral tokens, if useful
│   ├── config/                      # Shared tooling/runtime-safe config
│   └── test-utils/                  # Reusable test helpers, if justified
│
├── tooling/
│   ├── generators/
│   ├── architecture-tests/
│   └── scripts/
│
├── docs/
└── rules/
```

### 3.1 Package ownership requirements

Every package MUST have:

- One clear responsibility and owner.
- A deliberate public entry point.
- An explicit list of supported runtimes (browser, Node.js, React Native, or combinations).
- An explicit dependency policy.
- A test strategy.
- At least one real consumer or an approved, concrete reason for creating it now.
- No hidden dependency on an application directory.

A package MUST NOT import from `apps/*`. Apps may depend on packages; packages must not depend on app implementations.

### 3.2 No universal shared dumping ground

Do not create `packages/shared`, `packages/common`, `packages/utils`, or `packages/types` as a home for unrelated code. Prefer a name that states the capability and ownership, such as `@repo/contracts`, `@repo/api-client`, or `@repo/design-tokens`.

A shared package is not a shortcut for avoiding a decision about ownership. If a component is used by only one feature in one app, keep it in that feature.

---

## 4. Canonical TanStack Start structure

The following structure is the default for `apps/web` and `apps/admin`. Do not create every optional folder in advance. Add a directory only when it contains real code.

```text
apps/web/
├── public/
├── src/
│   ├── routes/
│   │   ├── __root.tsx
│   │   ├── index.tsx
│   │   ├── _auth/
│   │   │   ├── route.tsx
│   │   │   ├── login.tsx
│   │   │   └── register.tsx
│   │   └── _app/
│   │       ├── route.tsx
│   │       ├── dashboard/
│   │       │   └── index.tsx
│   │       └── users/
│   │           ├── index.tsx
│   │           └── $userId.tsx
│   │
│   ├── features/
│   │   ├── auth/
│   │   │   ├── components/
│   │   │   ├── hooks/
│   │   │   ├── api/
│   │   │   ├── models/
│   │   │   ├── utils/
│   │   │   ├── auth-screen.tsx
│   │   │   └── index.ts
│   │   ├── users/
│   │   │   ├── components/
│   │   │   ├── hooks/
│   │   │   ├── api/
│   │   │   ├── models/
│   │   │   ├── utils/
│   │   │   ├── users-screen.tsx
│   │   │   └── index.ts
│   │   └── dashboard/
│   │       ├── components/
│   │       ├── dashboard-screen.tsx
│   │       └── index.ts
│   │
│   ├── components/
│   │   ├── layouts/
│   │   └── shared/
│   ├── providers/
│   ├── integrations/
│   │   └── tanstack-query/
│   ├── lib/
│   │   ├── api/
│   │   ├── auth/
│   │   └── utils/
│   ├── styles/
│   ├── router.tsx
│   └── routeTree.gen.ts             # Generated; never hand-edit
├── package.json
└── vite.config.ts
```

### 4.1 `routes/` — navigation and route composition only

A route file may:

- Declare the URL path, route params and search-param validation.
- Declare route-level metadata and route-specific error/pending/not-found boundaries.
- Load or prefetch data required to enter the route, using approved data-access conventions.
- Apply UX-level route gating based on session state.
- Compose a feature screen and pass route-derived parameters.
- Define route layout nesting.

A route file MUST NOT:

- Contain a large feature implementation.
- Define reusable feature components inline.
- Become the owner of business rules.
- Import Prisma, database clients, privileged SDKs, or backend internals.
- Treat client-side route protection as authorization.
- Duplicate query definitions already owned by a feature.

**Preferred route composition:**

```tsx
// routes/_app/users/index.tsx
import { UsersScreen } from "@/features/users";

export const Route = createFileRoute("/_app/users/")({
  component: UsersRoute,
});

function UsersRoute(): JSX.Element {
  return <UsersScreen />;
}
```

For a parameter route, validate the parameter at the route boundary and pass the validated identifier into the feature screen. Keep the route adapter thin.

### 4.2 `features/` — user-facing capabilities

A feature represents a coherent capability from the user's perspective, not a technical category. Examples include `auth`, `users`, `organizations`, `billing`, `notifications`, and `reports`.

A feature owns its:

- Feature-specific components.
- Feature-specific hooks.
- Feature-specific API query/mutation definitions.
- Feature-specific view models and UI-only types.
- Feature-specific utility functions.
- Feature screen or composition root.
- Public entry point.
- Tests and fixtures close to the implementation, following repository test conventions.

Feature names should reflect product language. Do not create a feature for every component or every endpoint.

### 4.3 Feature folder: progressive structure

A simple feature should remain simple:

```text
features/notifications/
├── components/
│   └── notification-list.tsx
├── notifications-screen.tsx
└── index.ts
```

A feature with server data may grow to:

```text
features/users/
├── components/
│   ├── user-card.tsx
│   ├── user-form.tsx
│   └── user-table.tsx
├── hooks/
│   └── use-users.ts
├── api/
│   ├── users.queries.ts
│   ├── users.mutations.ts
│   └── users.query-keys.ts
├── models/
│   └── user-view-model.ts
├── utils/
│   └── format-user-name.ts
├── users-screen.tsx
├── users-screen.spec.tsx
└── index.ts
```

Only add `models/` when there is a real presentation model or mapping need. Only add `utils/` when feature-specific pure helpers exist. Do not create empty folders.

### 4.4 Feature folder responsibilities

| Folder/file | Put here | Do not put here |
|---|---|---|
| `components/` | Components owned by this feature | Generic design-system primitives used across unrelated features |
| `hooks/` | Feature hooks coordinating feature behaviour | Every function that happens to start with `use` regardless of ownership |
| `api/` | Feature query options, mutation options, query keys, transport calls when not centralised | Zod API contract definitions copied from `@repo/contracts` |
| `models/` | UI view models and feature-specific derived presentation types | Prisma model types or duplicated API contract types |
| `utils/` | Pure feature-specific helper functions | Cross-feature business rules or arbitrary shared helpers |
| `*-screen.tsx` | Feature screen composition and orchestration | Route definitions or a second router |
| `index.ts` | Deliberate public exports | Wildcard re-export of every internal file |

### 4.5 Feature public API

Every feature that is imported outside its own directory MUST expose a deliberate public API. Cross-feature imports must use that public API.

```ts
// features/users/index.ts
export { UsersScreen } from "./users-screen";
export { UserCard } from "./components/user-card";
export type { UserViewModel } from "./models/user-view-model";
```

Consumer:

```ts
import { UserCard } from "@/features/users";
```

Forbidden deep import from another feature:

```ts
import { UserCard } from "@/features/users/components/user-card";
```

Internal files within the same feature may use relative imports. Avoid circular imports and avoid exporting implementation details that consumers do not need.

### 4.6 Feature-to-feature dependencies

Prefer no feature-to-feature dependencies. If one feature genuinely needs another capability:

1. Confirm that the dependency represents a real product relationship, not a convenience import.
2. Import only the other feature's public API.
3. Keep the dependency one-directional.
4. Check whether the shared capability belongs in a neutral package or app-level composition instead.
5. Add an architecture test if the dependency is an approved exception.

Do not make two features mutually dependent. Move shared orchestration to a higher-level composition boundary or extract a genuinely reusable capability.

---

## 5. Canonical Expo structure

Expo Router reserves `src/app/` for filesystem routes. Keep route modules there and put feature implementations elsewhere.

```text
apps/mobile/
├── assets/
├── src/
│   ├── app/
│   │   ├── _layout.tsx
│   │   ├── index.tsx
│   │   ├── (auth)/
│   │   │   ├── _layout.tsx
│   │   │   ├── login.tsx
│   │   │   └── register.tsx
│   │   └── (app)/
│   │       ├── _layout.tsx
│   │       ├── index.tsx
│   │       └── users/
│   │           ├── index.tsx
│   │           └── [userId].tsx
│   │
│   ├── features/
│   │   ├── auth/
│   │   │   ├── components/
│   │   │   ├── hooks/
│   │   │   ├── api/
│   │   │   ├── models/
│   │   │   ├── utils/
│   │   │   ├── auth-screen.tsx
│   │   │   └── index.ts
│   │   └── users/
│   │       ├── components/
│   │       ├── hooks/
│   │       ├── api/
│   │       ├── models/
│   │       ├── utils/
│   │       ├── users-screen.tsx
│   │       └── index.ts
│   │
│   ├── components/
│   │   ├── layouts/
│   │   └── shared/
│   ├── providers/
│   ├── integrations/
│   ├── lib/
│   ├── theme/
│   ├── constants/
│   └── utils/
├── app.config.ts
├── eas.json
└── package.json
```

### 5.1 Expo route rules

- `src/app/` contains route files, route layouts and route-level composition only.
- Route files import feature screens through their public entry points.
- Do not put reusable feature components inside `src/app/`.
- Do not put API clients, query definitions, business workflows or general-purpose hooks in `src/app/`.
- Use Expo Router's route groups, dynamic segment conventions and layouts as intended.
- Treat route params, deep links and push notification payloads as untrusted input; validate them before use.
- Do not hand-edit generated route types or generated router artefacts.

### 5.2 Native-specific boundaries

- Native-only implementations belong in `apps/mobile` or `packages/ui-native` when genuinely shared.
- Secure storage, notifications, camera, filesystem, biometric and other device capabilities belong behind clear adapters when they are used by multiple features or need isolation/testing.
- Do not abstract a one-line native API call without a reason. Introduce an adapter when it owns security, lifecycle, platform differences, replacement or test seams.
- Do not import web-only UI components or browser-only APIs into native code.
- Verify native behaviour on actual supported platforms; a web preview is not proof of iOS/Android correctness.

---

## 6. Shared components and UI package boundaries

### 6.1 Three levels of component ownership

| Level | Location | Examples |
|---|---|---|
| Feature component | `features/<feature>/components/` | User form, billing summary, notification list |
| App-shared component | `src/components/shared/` | App-specific page header, app logo, app-specific empty state |
| Design-system primitive | `@repo/ui-web` or `@repo/ui-native` | Button, input, dialog, typography, platform primitive |

Do not promote a feature component to app-shared merely because it is used twice within the same feature. Do not promote an app component to a package merely because two apps have similar-looking markup.

### 6.2 Extraction criteria

Extract a component into a shared package only when all relevant conditions are met:

- There are multiple real consumers or an approved cross-app design-system requirement.
- The component has a stable, platform-appropriate API.
- It does not contain feature-specific business decisions.
- Its dependencies are supported by every consuming runtime.
- Accessibility, theming, responsive behaviour and testing can be owned centrally.
- The package's ownership and release/change impact are understood.

### 6.3 Web and native are not automatically one UI package

Do not force DOM components and React Native components into one runtime package. Share design tokens and platform-neutral definitions where appropriate, but maintain platform-specific component implementations when primitives, accessibility APIs, styling, navigation or lifecycle differ.

### 6.4 UI primitives are data-agnostic

A low-level UI primitive must not know about `User`, `Invoice`, `Organization`, API endpoints, permissions or backend response shapes. It receives generic props and callbacks. Feature-level components adapt domain/contract data into primitive props.

---

## 7. Zod contract architecture — mandatory shared source

The shared Zod package is the single source of truth for API transport schemas and inferred transport types.

```text
packages/contracts/
├── src/
│   ├── common/
│   ├── errors/
│   ├── pagination/
│   ├── identity/
│   ├── users/
│   ├── organizations/
│   ├── billing/
│   └── index.ts
├── package.json
└── tsconfig.json
```

Package name: `@repo/contracts`.

### 7.1 Ownership rules

- Request schemas belong in `@repo/contracts`.
- Response schemas belong in `@repo/contracts`.
- Shared route-param/query-param schemas belong in `@repo/contracts` when they are part of the public API contract.
- Shared pagination, sorting, filtering and error-envelope schemas belong in `@repo/contracts`.
- Shared transport types are inferred from the Zod schemas.
- Backend, web, admin and mobile import the same contract definitions.
- Swagger/OpenAPI definitions are generated from Zod schemas using the approved Zod/OpenAPI integration.
- Prisma models and generated Prisma types are persistence details and MUST NOT define public API contracts.

### 7.2 What does not belong in `@repo/contracts`

- Prisma model types, database records or ORM clients.
- Backend domain aggregates/entities/value objects.
- React components, React hooks or UI state.
- App-specific form presentation state.
- Device-specific types or browser APIs.
- Server secrets, service implementations or database access.
- A frontend-only confirmation field that is not sent to the API.

### 7.3 Example

```ts
// packages/contracts/src/users/create-user.schema.ts
import { z } from "zod";

export const createUserSchema = z.object({
  email: z.email(),
  displayName: z.string().trim().min(1).max(100),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
```

Both clients and the backend import this schema. Do not redeclare it in `apps/web`, `apps/admin`, `apps/mobile`, or `apps/api`.

A frontend form may compose the shared schema with UI-only state if necessary, but it must not fork or silently weaken the API contract. Keep UI-only fields separate and explicitly map the validated form output to the shared request type.

### 7.4 Prisma is persistence only

Prisma owns database schema representation, migrations, generated database client and persistence access. It does not own:

- Public request/response payloads.
- Swagger/OpenAPI contract definitions.
- Frontend types.
- Shared validation rules.

Map between Prisma persistence records, backend domain objects and Zod transport outputs at explicit boundaries. Do not return raw Prisma objects from controllers merely because their current shape resembles the API response.

### 7.5 Swagger/OpenAPI

Swagger/OpenAPI must be derived from the shared Zod contract schemas using the repository-approved integration. Do not maintain a parallel set of handwritten Swagger DTOs or use Prisma models as Swagger payloads. If an OpenAPI-specific annotation is needed, attach it to or derive it from the Zod contract according to the chosen integration. Test that generated OpenAPI request and response schemas match the runtime contracts.

---

## 8. Frontend data access and state ownership

### 8.1 API client

The API client is transport infrastructure. It owns base URL configuration, headers, credential/session integration, request serialization, response parsing and transport error normalisation. It must not own feature business workflows.

A shared `@repo/api-client` package is justified when multiple apps consume the same client behaviour and the package can support browser, server and native runtimes safely. If runtime-specific credential handling differs, provide explicit runtime adapters or keep thin app-specific client construction around shared transport primitives.

Never put browser-only globals, React hooks, native modules or server secrets in a runtime-neutral package.

### 8.2 Feature API directory

A feature's `api/` directory owns feature-specific query/mutation definitions and query keys. Example:

```text
features/users/api/
├── users.query-keys.ts
├── users.queries.ts
└── users.mutations.ts
```

Use the repository's approved TanStack Query conventions. Query keys must be stable, hierarchical and scoped to relevant identity/tenant context. Mutations must invalidate or update the correct query keys. Do not create a repository class for every endpoint by default.

### 8.3 State ownership

| State | Owner |
|---|---|
| Remote API data | TanStack Query |
| URL filters, sorting, pagination, tabs when shareable | Router search params |
| Local component interaction | React state / local component state |
| Cross-component client-only UI state | Focused Zustand store, only when justified |
| Form values and field errors | Approved form library / form component |
| Authoritative business state | NestJS backend and database |
| Authenticated principal and permissions | Trusted backend/session source; client copy is display context only |

Do not copy TanStack Query data into Zustand to make it globally available. Do not mirror URL state in a second store without a synchronisation reason. Do not put server data into component state through an effect unless there is a clearly distinct editable draft lifecycle.

### 8.4 Read and mutation responsibilities

- Query definitions describe reads and caching.
- Mutation definitions describe writes and cache effects.
- Components render state and collect user intent.
- Feature screens compose the workflow.
- Backend endpoints enforce validation, authorization and business rules.

The frontend's separation of queries and mutations is a client data-access convention. It does not replace backend CQRS.

---

## 9. Component composition: presentational and orchestration responsibilities

### 9.1 Presentational components

Presentational components:

- Receive explicit props.
- Render visual states.
- Emit user intent through callbacks.
- Remain independent of API clients, query caches and feature-specific persistence.
- Avoid owning remote data fetching.
- Have accessible names, keyboard behaviour and visible focus states.

Example:

```tsx
type UserCardProps = {
  user: UserViewModel;
  onEdit: (userId: string) => void;
};

export function UserCard({ user, onEdit }: UserCardProps): JSX.Element {
  return (
    <article>
      <h3>{user.displayName}</h3>
      <button type="button" onClick={() => onEdit(user.id)}>
        Edit
      </button>
    </article>
  );
}
```

### 9.2 Feature orchestration components

Feature screens or orchestration components may:

- Call feature hooks and query/mutation hooks.
- Coordinate user interactions.
- Map transport data to presentation models.
- Own loading, error, empty and success state composition.
- Coordinate dialogs, sheets and multi-step UI flows.
- Pass simple props and callbacks into presentational components.

Do not call a component “smart” or “dumb” as a reason to create needless layers. The goal is a clear dependency boundary, not a rigid two-component tax.

### 9.3 Avoid both extremes

**Too much responsibility:** a 900-line page component containing routing, API calls, validation, business policy, table columns, dialogs and every child component.

**Too much fragmentation:** a one-field component split into six files, each wrapping one line of logic, with no independent reuse or testing benefit.

Split when a unit has a clear responsibility, meaningful complexity, independent behaviour, reuse, or a useful test boundary.

---

## 10. Routing and screen composition

### 10.1 TanStack Start

- File-based route modules define route topology.
- Route loaders should load/prefetch route-critical data using the agreed Query integration.
- Route params and search params must be validated at the route boundary.
- Route components should compose feature screens rather than duplicate them.
- Route-level pending, error and not-found UI should follow consistent application conventions.
- Server functions are server entry points, not permission to create a second backend or bypass NestJS ownership.
- If a server function is used, validate input, authenticate, authorize, enforce tenant scope and call the appropriate application/backend capability.
- Keep server-only imports out of client modules and verify bundling boundaries.

### 10.2 Expo Router

- `src/app/` is the routing tree.
- Route files should be small adapters to feature screens.
- Route groups organise navigation; they are not business bounded contexts.
- Deep-link and notification payloads must be validated before use.
- Route guards are UX only; backend access is independently authorized.

### 10.3 Shared screen logic across apps

Do not assume web and mobile screens should share the same component. Share only platform-neutral behaviour or contracts where runtime semantics genuinely match. It is acceptable and often correct for web and native to have separate screens that call the same backend contract.

---

## 11. Authentication and cross-platform shared capabilities

Authentication is security-sensitive and may justify a shared package, but the package boundary must be explicit.

### 11.1 Separate shared capability from app composition

Potential shared auth package responsibilities:

- Runtime-neutral auth contracts and result types that are not already in `@repo/contracts`.
- Shared protocol/state-machine logic that is genuinely identical across apps.
- Platform-neutral orchestration that has no browser/native dependency.
- Explicit ports where multiple runtimes require different secure credential/session adapters.

App-specific responsibilities:

- Web cookie/session integration and browser navigation.
- Native secure storage and lifecycle handling.
- App-specific login/register screens and visual composition.
- Router integration and redirect destinations.
- App-specific provider wiring.

Do not move an entire screen or a router-specific hook into a shared package just because the feature name is the same. Do not make a shared package depend on TanStack Router and Expo Router simultaneously.

### 11.2 Auth security

- The backend is authoritative for authentication and authorization.
- Never treat client-side role/permission state as proof of access.
- Never store credentials in ordinary unencrypted storage when a secure platform facility is required.
- Do not log tokens, credentials, recovery codes or sensitive auth payloads.
- Handle logout, account switching, tenant switching and session expiry by clearing or scoping cached data correctly.
- Treat redirect URLs and callback parameters as untrusted input.

---

## 12. Naming conventions

Use consistent, searchable, responsibility-revealing names.

| Item | Convention | Example |
|---|---|---|
| Feature directory | `kebab-case` business capability | `organizations/` |
| Component file | `kebab-case.tsx` | `organization-card.tsx` |
| Hook file | `use-*.ts` | `use-organizations.ts` |
| Query file | `*.queries.ts` | `organizations.queries.ts` |
| Mutation file | `*.mutations.ts` | `organizations.mutations.ts` |
| Query key file | `*.query-keys.ts` | `organizations.query-keys.ts` |
| Screen file | `<feature>-screen.tsx` | `organizations-screen.tsx` |
| View model | `*.view-model.ts` or established repo convention | `organization.view-model.ts` |
| Zod schema | `*.schema.ts` | `create-organization.schema.ts` |
| Route file | Framework-required route naming | `index.tsx`, `$userId.tsx` |
| Public feature entry | `index.ts` | `features/users/index.ts` |

Do not use vague names such as `manager.ts`, `handler.ts`, `helper.ts`, `common.ts`, `data.ts` or `misc.ts` without a meaningful domain/feature prefix and a clear responsibility.

---

## 13. Import and dependency direction

The intended dependency direction is:

```text
Route modules
    ↓
Feature public APIs / feature screens
    ↓
Feature components, hooks and API definitions
    ↓
Shared packages (contracts, API client, UI primitives)
```

This is a conceptual dependency map, not a requirement that every component imports every layer. Dependencies must remain acyclic.

### 13.1 Allowed and forbidden dependencies

| Importing area | May import | Must not import |
|---|---|---|
| Route | Feature public API, app providers, route-safe utilities | Feature private internals, Prisma, backend domain/infrastructure |
| Feature | Its own internals, approved shared packages, other feature public APIs only by exception | Other feature private paths, app route modules |
| UI primitive package | Platform UI dependencies, tokens, generic types | Feature code, API client, contracts tied to product features, app code |
| Contracts package | Zod and platform-neutral dependencies | React, NestJS, Prisma, app code, browser/native APIs |
| API client package | Contracts and runtime-safe transport dependencies | React UI, Prisma, backend internals, app-specific route modules |
| App components | Generic UI and app-safe feature public APIs | Database clients and server-only modules |

### 13.2 No circular dependencies

Circular imports are prohibited. Resolve them by:

- Moving a truly shared type to the correct owning package.
- Inverting the dependency through a callback or small interface where justified.
- Moving orchestration to an app-level composition boundary.
- Removing unnecessary cross-feature coupling.

Do not create a `shared` folder solely to silence a circular dependency warning.

### 13.3 Public exports and barrels

Use public entry points at package and feature boundaries. Avoid giant wildcard barrels that re-export all internals, create cycles, or pull server-only code into client bundles. Use explicit exports. Do not add a barrel to every directory automatically.

---

## 14. Testing structure and expectations

Tests should be close to the unit they verify unless repository conventions require central test directories.

| Unit | Required evidence |
|---|---|
| Presentational component | Rendering, accessible interaction, variants and edge states |
| Feature hook | Query/mutation behaviour, error/loading states and cache effects |
| Feature screen | Composition, user workflows and state transitions |
| Route | Params/search validation, loaders, pending/error/not-found and redirect behaviour |
| Shared UI package | Component API, accessibility, tokens and supported runtime behaviour |
| Contracts package | Schema valid/invalid cases, refinements, transforms and compatibility |
| API client | Serialization, parsing, auth/session behaviour and transport errors |
| Native adapter | Unit tests plus simulator/device verification where native behaviour is involved |

Do not test only implementation details. Prefer user-visible behaviour and meaningful boundary tests. Keep fixtures representative and avoid brittle snapshots as the sole evidence.

Architecture tests must verify the import rules in section 13. CI should fail when forbidden dependencies or cross-feature deep imports are introduced.

---

## 15. Folder creation and code-generation rules

### 15.1 Progressive structure is mandatory

Start with the smallest structure that expresses the real feature. Example:

```text
features/help-center/
├── components/
│   └── help-article-list.tsx
├── help-center-screen.tsx
└── index.ts
```

When server data arrives, add `api/`. When repeated stateful logic emerges, add `hooks/`. When a presentation mapping is genuinely useful, add `models/`. Do not pre-create empty directories.

### 15.2 Generators

Provide generators for repeatable scaffolding, for example:

```bash
pnpm generate:feature users --app web
pnpm generate:feature users --app mobile
```

The generator MUST:

- Follow the canonical structure in this document.
- Create only the directories required by the selected feature template.
- Create a deliberate public entry point.
- Include a minimal screen and appropriate tests where the generator's template promises them.
- Use the repository's naming and import conventions.
- Avoid generating empty `domain`, `application`, `infrastructure`, `repositories`, `services` or `ports` folders.
- Never overwrite existing files without explicit confirmation or a safe dry-run/preview.

Generated output is a starting point, not proof of correctness. The agent must inspect and adapt it.

### 15.3 Avoid generator overengineering

Do not build a large generator framework before the folder conventions are stable. Start with a small, tested script or existing repository generator mechanism. Record supported options and test generated output.

---

## 16. Decision guide: where does this file go?

| If the file... | Put it in... |
|---|---|
| Defines a URL, route param or route layout | Framework route directory |
| Composes a feature for a URL | Route file or route-level layout |
| Implements a user capability | `features/<capability>/` |
| Is used only by one feature | That feature's `components/`, `hooks/`, `api/`, `models/` or `utils/` |
| Is an app-specific layout | `src/components/layouts/` |
| Is shared by multiple unrelated features in one app | `src/components/shared/`, if genuinely generic |
| Is a reusable generic web primitive across apps | `@repo/ui-web` |
| Is a reusable generic native primitive across apps | `@repo/ui-native` |
| Defines a public API request/response schema | `@repo/contracts` |
| Defines an API query or mutation | Feature `api/` |
| Configures a library/provider for the whole app | `providers/` or `integrations/` |
| Is a runtime-safe shared transport function | `@repo/api-client`, if shared and justified |
| Is a UI-only view model | Feature `models/` |
| Is a backend aggregate, repository or domain service | `apps/api`, never frontend |
| Is a Prisma record/client/migration | Backend persistence only |

### 16.1 Questions to ask before creating a folder

1. What responsibility will this folder own?
2. Does that responsibility already have an owner?
3. Is there real code to put in it now?
4. Is the scope feature-specific, app-specific or cross-app?
5. Would a junior developer understand the name without reading an architecture essay?
6. Does this create a new dependency direction?
7. Is the abstraction reducing coupling or merely adding indirection?
8. Can the code remain in the current folder without harming cohesion?

If the answers are unclear, do not create the folder yet. Ask or inspect existing patterns.

---

## 17. Do's — required good practices

### Structure and ownership

- **DO** organise UI code by user-facing feature/capability.
- **DO** keep route files small and delegate to feature public APIs.
- **DO** keep feature-specific components, hooks, API definitions and utilities inside the feature.
- **DO** create only folders that contain real, owned code.
- **DO** use explicit names that reveal responsibility.
- **DO** document the public API of shared packages and features.
- **DO** keep app-specific composition inside the app.
- **DO** preserve platform-specific differences between web and native.

### Contracts and data

- **DO** import shared API schemas and inferred types from `@repo/contracts`.
- **DO** derive Swagger/OpenAPI from Zod contracts using the approved integration.
- **DO** map API transport responses to view models only when the UI needs a distinct presentation shape.
- **DO** use TanStack Query for remote state and define stable query keys.
- **DO** put shareable filter/sort/page state in URL search params where practical.
- **DO** handle loading, error, empty, success and stale states deliberately.
- **DO** validate untrusted route, deep-link, notification and server-function inputs.

### Components and UX

- **DO** make low-level UI components data-agnostic.
- **DO** pass data and callbacks through explicit props.
- **DO** use semantic HTML/native primitives and accessible interactions.
- **DO** keep feature workflows in feature-level orchestration.
- **DO** follow the shared design-system tokens and component conventions.
- **DO** verify responsive and platform-specific behaviour.

### Dependencies and quality

- **DO** use feature public entry points for cross-feature imports.
- **DO** enforce import boundaries and cycle checks in CI.
- **DO** write tests for user-visible behaviour and architectural boundaries.
- **DO** inspect existing repository structure before adding a new convention.
- **DO** record material architecture exceptions in an ADR.
- **DO** run all repository quality gates before declaring completion.

---

## 18. Don'ts — prohibited practices

### Structure and ownership

- **DON'T** organise the frontend primarily into global `components`, `services`, `hooks`, `types` and `utils` folders that mix unrelated features.
- **DON'T** create `domain/application/infrastructure/ports/repositories` inside every frontend feature by default.
- **DON'T** create `pages/` or `screens/` as a second route system when the framework already owns routes; use a clearly named feature screen only when it is the feature composition unit.
- **DON'T** put feature implementation files in TanStack Start or Expo route directories.
- **DON'T** create empty folders to make the tree look architectural.
- **DON'T** extract code into a package based on hypothetical future reuse.
- **DON'T** create a universal `shared`, `common`, `core` or `misc` dumping ground.
- **DON'T** duplicate the same feature's implementation across apps when a genuinely platform-neutral capability can be shared; equally, don't force platform-specific UI into a shared component.

### Contracts and data

- **DON'T** redeclare API Zod schemas in web, admin, mobile or API apps.
- **DON'T** use Prisma-generated types as public API or Swagger contracts.
- **DON'T** import Prisma or backend domain models into frontend code.
- **DON'T** create separate handwritten Swagger DTOs that drift from Zod.
- **DON'T** maintain a second interface/type beside a Zod schema for the same transport payload.
- **DON'T** copy TanStack Query data into Zustand or local state without a distinct editable-draft lifecycle.
- **DON'T** treat client-side validation, role checks or route guards as security enforcement.

### Components and dependencies

- **DON'T** let low-level UI primitives call APIs or know feature-specific data models.
- **DON'T** let a route module become a giant page implementation.
- **DON'T** import another feature's private files.
- **DON'T** create circular feature dependencies.
- **DON'T** wrap every API call in a repository class without a demonstrated need.
- **DON'T** introduce a custom navigation abstraction that simply renames or wraps the router without a real cross-platform/use-case requirement.
- **DON'T** place server-only modules, secrets, database clients or privileged SDKs in browser/native dependency graphs.

### Process

- **DON'T** assume generated scaffolding is correct without review.
- **DON'T** add a library or abstraction solely because it appears in a framework ecosystem catalogue.
- **DON'T** silently introduce a new folder convention that conflicts with this document.
- **DON'T** claim an architecture test or platform build passed unless it was run and the result observed.

---

## 19. Red Flags & Anti-Patterns

| Red flag | Why it is wrong | Correct alternative |
|---|---|---|
| Global feature-agnostic `services/` | Ownership and coupling become invisible | Put operations in the owning feature's `api/` or workflow module |
| Global `types/` | Types lose context and become a dumping ground | Keep UI types in feature `models/`; transport types in `@repo/contracts` |
| Global `hooks/` containing feature hooks | Features become coupled through a global directory | Keep feature hooks with their feature |
| API schema duplicated in a feature | Contracts drift across apps | Import from `@repo/contracts` |
| Prisma type used as response type | Persistence changes leak into public API | Map persistence record to domain/transport model |
| `application/` in every UI feature | Backend layering is copied without a need | Use feature folders and add orchestration only when complexity warrants it |
| `infrastructure/` around a simple fetch | Indirection hides rather than clarifies | Use the approved API client and feature query/mutation definitions |
| Every endpoint wrapped in a repository | Adds ceremony without a useful boundary | Use typed API functions/query options; abstract only when policy or substitution requires it |
| Giant route files | Navigation and feature implementation are mixed | Route delegates to a feature screen |
| Feature imports another feature's internals | Refactors break unrelated consumers | Import the feature's public API |
| `shared/` contains unrelated things | No clear owner or change boundary | Keep code local or create a named package with real consumers |
| One UI package for DOM and native | Runtime and accessibility assumptions conflict | Separate web/native packages; share tokens where possible |
| Query cache mirrored into Zustand | Two sources of truth drift | Query owns remote data; Zustand owns client-only state |
| Client route guard treated as auth | Direct API calls bypass UI | Enforce authentication and authorization on backend/server entry points |
| Generic navigation service wrapping router methods | Adds a second navigation vocabulary | Use router APIs; abstract only a real cross-runtime capability |
| Empty feature directories | False structure and navigation noise | Add folders when code exists |
| Over-fragmented components | Harder navigation and indirection | Split by meaningful responsibility, complexity or test boundary |
| Giant all-purpose feature component | Hard to reason about and test | Separate screen orchestration and cohesive presentational components |

---

## 20. Architecture enforcement requirements

Documentation is not sufficient. The repository MUST automate the most important rules.

### 20.1 Required checks

At minimum, implement checks for:

1. No imports from `apps/*` inside `packages/*`.
2. No Prisma imports in `apps/web`, `apps/admin`, `apps/mobile`, or frontend packages.
3. No imports from backend domain/infrastructure paths in frontend apps.
4. No cross-feature deep imports.
5. No circular dependencies.
6. No server-only modules in client/browser/native bundles.
7. No duplicate API contract schemas in frontend app directories when the canonical schema exists in `@repo/contracts`.
8. No forbidden web/native package cross-imports.
9. No generated route files manually modified (where repository tooling can detect this).
10. Shared package dependency constraints and supported-runtime boundaries.

Use the repository's chosen tooling (Oxlint restrictions, dependency graph tooling, custom architecture tests or equivalent). Do not add a second lint tool without approval. If a rule cannot be enforced statically, add a test, CI script or documented review check.

### 20.2 Enforcement should be explainable

A failed check must tell the developer:

- Which import or boundary is invalid.
- Which rule was violated.
- Why the boundary exists.
- The preferred valid alternative.

Avoid opaque scripts that merely print “architecture violation.”

### 20.3 CI and local verification

Architecture checks must run locally and in CI. A developer must be able to run the same command before opening a PR. The exact root commands must follow the repository's package scripts and universal quality gates.

---

## 21. Required feature implementation workflow for agents

Before creating or modifying frontend folders, the coding agent MUST:

1. Read this rule and the relevant framework rule (`57` for TanStack Start or `04` for Expo).
2. Inspect the existing app's folder tree and at least two neighbouring features.
3. Inspect the app's path aliases, package exports, lint rules and test conventions.
4. Identify whether the work belongs to an existing feature or creates a new business capability.
5. Identify which API contracts already exist in `@repo/contracts`.
6. Identify the owning API client and TanStack Query conventions.
7. Propose the smallest file/folder change that satisfies the requirement.
8. Explain any new abstraction or package and why a simpler local implementation is insufficient.
9. Implement with tests and update architecture enforcement if a new boundary is introduced.
10. Run lint, typecheck, tests, architecture checks and relevant app builds.
11. Report changed files, decisions, checks actually run, results and any remaining limitations.

### 21.1 Do not create a parallel convention

If an existing feature uses a different structure, inspect whether it is an approved legacy exception or an inconsistency. Do not blindly copy a bad pattern. Do not perform a broad migration without user approval and a phased plan. Report material inconsistencies and propose a migration separately.

### 21.2 When to ask the user

Ask before proceeding when:

- A new shared package changes monorepo ownership or runtime boundaries.
- Two existing architecture rules conflict.
- A proposed change requires moving many features or changing public exports.
- A feature boundary is ambiguous and materially affects data ownership or security.
- The correct platform/runtime support cannot be inferred from the project profile.

Do not ask for approval for ordinary file placement decisions already covered by this standard.

---

## 22. Worked example: adding a users screen

Requirement: show a paginated user list with search and an edit action in the web application.

### Step 1 — inspect contracts

Look in `@repo/contracts` for user response, pagination, filtering and search schemas. Reuse them. If a required public contract is missing, add it to the contracts package and update the backend/OpenAPI contract path as part of the same planned change.

### Step 2 — add feature data access

```text
features/users/api/
├── users.query-keys.ts
└── users.queries.ts
```

The query definition uses the shared API client and shared contract types. It does not import Prisma or define a duplicate Zod response schema.

### Step 3 — add feature components

```text
features/users/components/
├── user-table.tsx
├── user-search.tsx
└── user-status-badge.tsx
```

The table receives rows, state and callbacks. It does not fetch its own data or know the API endpoint.

### Step 4 — compose the feature screen

`users-screen.tsx` coordinates the query, URL search state, loading/error/empty states, table and edit interaction.

### Step 5 — route delegates

The route validates route/search state and renders `UsersScreen`.

### Step 6 — export intentionally

`features/users/index.ts` exports `UsersScreen` and any component that another feature genuinely needs. It does not wildcard-export every implementation file.

### Step 7 — test and enforce

Test search, pagination, loading/error/empty states, table interactions and query-key behaviour. Run architecture checks to ensure no deep import or forbidden dependency was introduced.

---

## 23. Worked example: adding a login screen to web and mobile

The web and mobile applications share the Zod request/response contracts and may share platform-neutral authentication behaviour. They do not have to share the same visual screen component.

```text
packages/
├── contracts/
│   └── src/identity/
│       ├── login.schema.ts
│       └── session-response.schema.ts
└── auth/                           # Only if shared runtime-neutral auth logic exists

apps/
├── web/src/
│   ├── routes/_auth/login.tsx
│   └── features/auth/
│       ├── components/login-form.tsx
│       ├── api/login.mutations.ts
│       ├── auth-screen.tsx
│       └── index.ts
└── mobile/src/
    ├── app/(auth)/login.tsx
    └── features/auth/
        ├── components/login-form.tsx
        ├── api/login.mutations.ts
        ├── auth-screen.tsx
        └── index.ts
```

Web owns browser session/cookie and navigation integration. Mobile owns native secure storage and native navigation/lifecycle integration. Both use the same API contract. Neither implements authoritative password, account status, tenant or authorization rules.

Do not create `packages/auth/web` and `packages/auth/mobile` merely to move app-specific screens into a package. A package is appropriate only if it owns reusable capability with a supported runtime contract.

---

## 24. Exceptions and ADR requirements

This document defines defaults, not a ban on all advanced frontend architecture. A more layered feature may be justified when it has:

- A complex multi-step workflow with independently testable orchestration.
- Multiple replaceable data sources or adapters.
- Offline-first synchronisation and conflict resolution.
- Complex client-side state machines.
- Multiple platform implementations of the same capability.
- A security-sensitive boundary that benefits from isolation.

When the exception materially changes dependency direction, package boundaries or team conventions, record an ADR containing:

1. Context and actual complexity.
2. Options considered, including the simpler default.
3. Why the default is insufficient.
4. New folders and their responsibilities.
5. Allowed dependency direction.
6. Testing and enforcement approach.
7. Costs and migration/maintenance implications.

Do not use “clean architecture,” “future-proofing,” “scalability,” or “best practice” as the sole justification. Explain the concrete problem the abstraction solves.

---

## 25. Definition of done for frontend structure changes

A frontend structural change is incomplete until:

- [ ] The code is placed according to feature/app/package ownership.
- [ ] Route modules remain thin and framework-compliant.
- [ ] No unnecessary or empty folders were added.
- [ ] Shared API schemas are imported from `@repo/contracts`.
- [ ] No Prisma or backend internals leak into frontend packages/apps.
- [ ] Cross-feature imports use public APIs and do not create cycles.
- [ ] UI primitives remain data-agnostic.
- [ ] Remote state and client state have clear owners.
- [ ] Tests cover meaningful behaviour and new boundaries.
- [ ] Architecture enforcement is updated when a new rule/boundary is introduced.
- [ ] Relevant documentation and generators are updated.
- [ ] All required repository quality gates pass, with observed output.
- [ ] The implementation report explains the structure and why each new folder/package exists.

---

## 26. Junior developer quick reference

When unsure, follow this sequence:

1. **Is it a URL?** Put it in the framework's route directory.
2. **Is it a capability?** Put it under `features/<capability>/`.
3. **Is it used only by this feature?** Keep it inside that feature.
4. **Is it a generic visual primitive?** Put it in the UI package only if genuinely shared; otherwise keep it app-local.
5. **Is it an API payload schema?** Import it from `@repo/contracts` or add it there.
6. **Is it a query or mutation?** Put its definition in the owning feature's `api/`.
7. **Is it remote data?** Let TanStack Query own it.
8. **Is it shareable navigation/filter state?** Prefer URL state.
9. **Is it backend business logic or persistence?** It belongs in NestJS, not the frontend.
10. **Does the folder feel like ceremony?** Start simpler and add it only when a real responsibility appears.

The guiding principle is:

> **Organise by capability, keep ownership local, share only stable contracts and reusable primitives, and make every abstraction earn its place.**

---

## 27. Agent self-review checklist

Before submitting a frontend PR, the agent must answer:

- Did I add a folder that has no concrete responsibility or content?
- Did I create a backend-style layer in the frontend without a real use case?
- Did I duplicate a Zod schema or infer a public API type from Prisma?
- Did I put feature code in a route file or route code in a feature?
- Did I create a global hook/service/type/util that belongs to a feature?
- Did I import another feature's private implementation?
- Did I introduce a circular dependency or a package-to-app dependency?
- Did I make a UI primitive aware of business data or API calls?
- Did I duplicate Query data in Zustand/local state?
- Did I make a shared package that mixes browser and native assumptions?
- Did I introduce a navigation abstraction that merely wraps the router?
- Did I omit loading, error, empty, success, accessibility or responsive states?
- Did I add an abstraction without explaining why a simpler solution fails?
- Did I update architecture tests and documentation where necessary?

Any “yes” answer requires correction or an explicit, approved exception before the work is considered complete.
