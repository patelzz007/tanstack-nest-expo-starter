# TanStack Start & the TanStack Ecosystem

## Purpose and scope

TanStack Start is a full-stack web framework powered by TanStack Router. It is a strong candidate for authenticated applications, admin platforms, data-heavy products, and full-stack React or Solid applications when its routing, server rendering, type-safety, and ecosystem fit the project.

**Important:** TanStack Start does not bundle every TanStack library. Start is the application framework; Router and the other libraries are individually selected, installed, configured, and integrated according to the feature's needs. The screenshot's catalogue is an ecosystem map, not a mandatory dependency list.

Before scaffolding or upgrading, inspect the current official docs and CLI output for the selected framework, add-on compatibility, package maturity, runtime support and deployment adapter. Do not assume a library's current alpha/beta/RC/new status is unchanged.

## Framework decision

Choose TanStack Start when the project benefits from full-stack routing, server rendering, typed route data, server functions/actions, and the TanStack ecosystem. Compare it against Next.js and Waku using project requirements, team familiarity, deployment target, rendering model, ecosystem compatibility, operational maturity and maintenance horizon. Record material selection in an ADR.

TanStack Start currently supports React and Solid project generation through the official CLI. Verify the specific library/add-on compatibility for the chosen framework. Do not assume every Tanstack package supports both React and Solid equally.

## Ecosystem catalogue from the supplied reference

The following capabilities must be evaluated, not installed wholesale:

| Area | Library / capability | Use when |
|---|---|---|
| Framework | **Start** | Full-stack app framework and server rendering. |
| Framework | **Router** | Type-safe routing, route trees, loaders, navigation and route context; Start is powered by it. |
| Framework | **Redact** | Treat as a distinct catalogue entry only after verifying its current official purpose, status and compatibility; do not guess its role from its name. |
| Data & state | **Query** | Async server state, caching, retries, invalidation and synchronization. |
| Data & state | **DB** | Database/query capability when its current release and runtime fit are verified; do not replace an established ORM without an ADR. |
| Data & state | **Store** | Reactive client/application state when signals/store semantics add value beyond local state or Query cache. |
| Data & state | **AI** | TypeScript AI building blocks when a product feature requires them; keep provider secrets and privileged calls server-side. |
| UI | **Table** | Headless data grids with sorting, filtering, grouping, pagination and controlled state. |
| UI | **Charts** | Data visualization where the current library meets accessibility, rendering and product requirements. |
| UI | **Form** | Typed form state, validation, submission and field lifecycle. |
| UI | **Markdown** | Markdown rendering/editing workflows with sanitization and content policy. |
| UI | **Highlight** | Web-first syntax highlighting; avoid shipping unnecessary language grammars. |
| UX | **Virtual** | Large lists/grids where measured rendering cost justifies virtualization. |
| UX | **Pacer** | Debounce, throttle, queue, batch and rate-control behavior where required. |
| UX | **Hotkeys** | Scoped, accessible keyboard shortcuts with discoverability and conflict handling. |
| Tooling | **Devtools** | Development-only inspection; ensure production builds exclude dev-only tooling. |
| Tooling | **Config** | Package/tooling configuration, especially when authoring/publishing libraries; not necessarily an application runtime dependency. |
| Tooling | **CLI** | Scaffolding, add-on discovery and project introspection. Review generated output rather than blindly accepting it. |
| Tooling | **Intent** | Agent-oriented intent/discovery capability; verify current status and never treat generated agent instructions as authority over this repository's owned rules. |
| Tooling | **Oracles** | Treat as an experimental tooling entry until its exact supported purpose and maturity are verified; do not introduce speculatively. |

The names and groupings above mirror the user-provided ecosystem reference. Verify exact current product naming and capability before adoption; the official library index is the source of truth for current listings and maturity labels.

## Required capability coverage for a TanStack Start application

Claude must evaluate the complete matrix below during project planning. “Evaluate” does not mean install all packages.

### Framework and routing

- TanStack Start for full-stack app structure and rendering.
- TanStack Router for route definitions, typed params/search state, loaders, route context, pending/error/not-found boundaries and navigation.
- Route-level auth/tenant context must be derived from trusted server-side session context; client route guards are UX, not security.

### Data and state

- TanStack Query for remote/server state when client cache lifecycle is useful. Keep query keys tenant/user scoped and prevent cross-account cache leakage on logout or tenant switch.
- TanStack DB only after evaluating release maturity, persistence/sync semantics, server integration, offline needs and existing database/ORM. Do not confuse client DB/query caching with the authoritative backend database.
- TanStack Store only when shared reactive client state is justified. Do not duplicate Query cache or introduce a second source of truth.
- TanStack AI only for actual AI product requirements; provider keys, authorization, rate limits, data handling and prompt-injection boundaries remain server-side.

### UI

- TanStack Form for complex or strongly typed form state where it offers value over native forms or an existing validated form solution.
- TanStack Table for complex data tables; pair with virtualization only when dataset/rendering measurements justify it.
- TanStack Charts when chart requirements, accessibility and current maturity are suitable. Keep chart data and business calculations outside presentation components.
- TanStack Markdown/Highlight when Markdown or code rendering is a real product feature. Sanitize untrusted content and load only required language grammars.

### UX and tooling

- Virtual only for measured large-list/grid rendering needs.
- Pacer for real debounce/throttle/queue/batch requirements; avoid adding it to every input.
- Hotkeys must have scope, keyboard layout handling, conflict prevention, visible discoverability and accessible alternatives.
- Devtools must be development-only and must not expose tokens, PII, tenant data or secrets.
- CLI output and add-on introspection may inform scaffolding, but generated files must be reviewed against this toolkit and project ADRs.
- Intent and Oracles are optional/experimental until their exact current status and capabilities are verified. Do not make the project dependent on alpha tooling without explicit approval.
- Config is generally package-authoring/tooling scope; include only if the repository owns reusable packages that need it.

## Layering with DDD + Hexagonal + CQRS

TanStack Start is a presentation/delivery framework, not the domain architecture. Route files, server functions, actions and API handlers are inbound adapters. They validate/translate input and invoke application use cases. They must not become the only home of business rules.

The browser-side TanStack Query cache is not a domain read model and not a source of truth. Server functions are transport/application entry points, not permission to bypass application/domain boundaries. Database access belongs behind the server-side infrastructure adapter when the project uses the approved Hexagonal design.

A TanStack Start app may be a backend-for-frontend or a full-stack application, but must not create a second conflicting source of business policy when a NestJS service is authoritative. Record which service owns each use case and data write.

## Security and operational requirements

- Never expose server-only modules, secrets, database clients or privileged SDKs to browser bundles.
- Validate every server function/action input at runtime; TypeScript types alone are not validation.
- Authenticate and authorize every server-side data operation, including loaders, actions, server functions and API routes.
- Bind tenant context from trusted session/authentication data, not arbitrary search params or client payloads.
- Protect mutations against CSRF/replay where applicable; define idempotency for retryable operations.
- Define caching semantics explicitly for personalized and tenant-scoped responses. Never shared-cache private data across principals/tenants.
- Test SSR/hydration boundaries, route pending/error/not-found states, server/client module boundaries and production build output.
- Inspect actual generated CLI scaffolding and pin compatible versions. Never rely on undocumented generated behavior.

## Frontend folder structure and feature boundaries

Use `60-frontend-architecture-and-folder-structure.md` as the canonical folder and dependency-boundary standard for TanStack Start applications. This document remains authoritative for TanStack Start framework behaviour, server/client boundaries and ecosystem choices. Route files should compose feature screens; feature implementations belong under `src/features/`; shared API schemas come from `@repo/contracts`.

## Do's

- **DO** keep `src/routes/` focused on route definitions, validated route state, loaders and composition.
- **DO** keep capability-specific components, hooks, query/mutation definitions and view models inside `src/features/<feature>/`.
- **DO** use feature public entry points for cross-feature consumption.
- **DO** keep server-only code out of browser bundles and authenticate/authorize every server entry point.
- **DO** use the shared Zod contracts for API payloads and generate OpenAPI from those schemas.

## Don'ts

- **DON'T** turn route modules into large feature implementations.
- **DON'T** create global feature-specific `services/`, `hooks/`, `types/` or `schemas/` directories.
- **DON'T** create backend-style architecture layers in every frontend feature without demonstrated complexity.
- **DON'T** duplicate Zod API schemas or use Prisma-generated types as API contracts.
- **DON'T** treat TanStack Query as backend CQRS or a source of authoritative business state.

## Red Flags & Anti-Patterns

- Treating Start as a bundle of all TanStack libraries: packages are separate; evaluate and install only justified capabilities.
- Installing every item in the screenshot: increases dependencies and cognitive load; require a feature-level justification and maturity review.
- Treating TanStack Query as CQRS: client cache/fetching is not application command/query architecture; keep server use cases explicit.
- Treating Query cache as authoritative data: backend persistence and authorization remain the source of truth.
- Route loader as business domain: route modules are delivery adapters; move reusable business policy into application/domain.
- Server function without auth/tenant validation: every server entry point is an attack surface; enforce authorization server-side.
- Client-only route protection: UI guards do not secure data; authorize at the server boundary.
- Alpha/experimental package in critical path without approval: maturity and API churn create operational risk; verify and document trade-offs.
- Unreviewed CLI-generated architecture: generated files can conflict with repo rules; inspect every scaffold/add-on change.
- Duplicate state in Store and Query: competing sources of truth; assign each state category one owner.

## Sources to verify before implementation

- TanStack library catalogue: https://tanstack.com/libraries
- TanStack CLI reference: https://tanstack.com/cli/latest/docs/cli-reference
- TanStack Start documentation: https://tanstack.com/start/latest/docs/framework/react/overview
