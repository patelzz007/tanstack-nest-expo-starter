# Project Profile

> Copy this file to `rules/project-profile.md` in the repository and fill it using evidence from the repository. Do not guess.

## Product and repository
- Product purpose:
- Repository type:
- Primary applications:

## Runtime and package management
- Runtime:
- Runtime version:
- Package manager:
- Package manager version:
- Module system:

## Technology choices
- Backend:
- Web:
- Mobile:
- Database:
- ORM:
- Validation:
- State management:
- Queue / broker:
- Cache:
- Unit test runner:
- Integration test runner:
- E2E test runner:

## Architecture decisions
- Architectural style:
- Bounded contexts:
- Tenant model:
- Authorization model:
- API contract source:
- Event contract source:
- Transaction ownership:
- Audit/retention policy:

## Commands (copy from actual manifests and CI)
- Install:
- Format check:
- Lint:
- Type check:
- Unit tests:
- Integration tests:
- E2E tests:
- Build:
- Local CI:
- Coverage command:
- Coverage provider (V8 / Istanbul / Jest provider):
- Current statements coverage:
- Current branches coverage:
- Current functions coverage:
- Current lines coverage:
- Enforced coverage thresholds:
- Coverage baseline / ratchet plan:
- Critical modules requiring 100% branch coverage:
- Approved coverage exclusions and rationale:

## Important paths
- Applications:
- Packages:
- Shared contracts:
- Database schema:
- Migrations:
- Tests:
- UI primitives:
- Design tokens:
- Assets:

## Design profile
- Brand / product direction:
- Typography:
- Color tokens:
- Spacing scale:
- Radius/elevation:
- Supported themes:
- Supported viewports:
- Existing reference screens:
- Strict design rules adopted (default: yes):
- Approved design exceptions:

## Explicit exceptions
For each exception:
- Rule:
- Reason:
- Scope:
- Risk:
- Approved by:
- Review / expiry:


## Security posture

- Authentication/session strategy: [inspect and document]
- Authorization model: [RBAC / ABAC / ReBAC / policies as actually implemented]
- Tenant isolation strategy: [single tenant / application scoping / PostgreSQL RLS / other]
- Secret management: [local development and production mechanisms]
- Security scan commands: [actual commands]
- Security exception owner/process: [actual process]

## Resource and memory budgets

- Runtime/deployment memory limits: [actual limits or NOT ESTABLISHED]
- Database connection pool limits: [actual configuration]
- Redis/cache limits and eviction: [actual configuration]
- Worker/queue concurrency and prefetch: [actual configuration]
- Request/upload/payload limits: [actual configuration]
- Relevant profiling/monitoring tools: [actual tools]

## Lifecycle and shutdown

- Application shutdown hooks: [actual implementation]
- Managed clients/workers that must close: [list]
- Mobile/native resources requiring explicit disposal: [if applicable]
- Leak/stress test commands: [actual commands or NOT AVAILABLE]


## SEO and content profile

- Public/indexable route groups: [inspect and list]
- Private/noindex route groups: [inspect and list]
- Production canonical origin: [validated configured origin; never infer from untrusted headers]
- Sitemap implementation and command/test: [actual implementation]
- Robots implementation and production policy: [actual implementation]
- Metadata ownership/conventions: [actual implementation]
- Supported locales and hreflang strategy: [actual implementation or NOT APPLICABLE]
- Structured data types actually used: [list or NONE]
- Content management/source of truth: [actual system]
- Editorial/content owner: [actual owner or NOT ESTABLISHED]
- Search analytics/monitoring: [actual tools or NOT CONFIGURED]
- SEO technical validation command: [actual command or NOT AVAILABLE]
- Content review/fact-check process: [actual process]
- Expo ASO/deep-link requirements: [if applicable]


## Web framework decisions

- Web app(s) and selected framework per app: [Next.js / TanStack Start React / TanStack Start Solid / Waku / SolidJS / none]
- Rendering model per app: [SSR / SSG / RSC / SPA / hybrid]
- TanStack libraries selected and justification: [Start / Router / Query / DB / Store / AI / Table / Charts / Form / Markdown / Highlight / Virtual / Pacer / Hotkeys / Devtools / Config / CLI / Intent / Oracles / Redact]
- Waku usage and server/client boundary policy: [if applicable]
- Solid major version and router/runtime choice: [if applicable]
- Framework ADR: [path]
