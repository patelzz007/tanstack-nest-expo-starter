# 50 — Agent-Friendly Turborepo Architecture — NestJS, DDD, CQRS & Multi-Tenancy

**Document type:** Mandatory repository architecture and agent operating rules  
**Status:** Proposed architecture baseline; repository inspection and user approval are required before adoption  
**Applies to:** Entire monorepo, every application, package, bounded context, tool, agent, and deployment unit  
**Primary objective:** Build a modular, multi-platform monorepo that remains understandable and safe for humans and AI coding agents as it grows.

---

# 0. Critical Instruction to Claude

You are responsible for designing and maintaining an agent-friendly monorepo architecture. Do not treat this document as permission to blindly generate the folder tree below.

**First inspect the actual repository, current manifests, tool versions, framework constraints, deployment model, and existing rules. Then interrogate the user about unresolved product and architecture decisions. Only then propose the final repository structure.**

The structure in this document is a reference architecture and a set of constraints. It is not a claim that every folder or package must exist on day one.

You must:

1. Read the root rulebook and project profile.
2. Read the relevant DDD, CQRS, tenancy, NestJS, monorepo, testing, security, and agent-execution rules.
3. Inspect actual workspace manifests and configuration.
4. Map application, package, bounded-context, and deployment ownership.
5. Challenge unnecessary complexity.
6. Produce an architecture proposal and decision log.
7. Obtain approval for material decisions.
8. Implement incrementally.
9. Keep architecture documentation, ADRs, implementation plan, and progress update synchronized.

Do not generate a giant directory tree first and invent responsibilities afterward.

# 1. Product and Platform Context

The intended repository is a Turborepo monorepo with multiple independently understandable applications and a NestJS backend.

## 1.1 Known platform intentions

| Platform | Intended technology | Status |
|---|---|---|
| Admin application | Next.js OR TanStack Start | Not finalized |
| Mobile application | Expo / React Native | Intended |
| Documentation application | Waku | Intended; verify current framework capabilities |
| Additional web platform A | Same family as selected admin framework, subject to validation | Not finalized |
| Additional web platform B | Same family as selected admin framework, subject to validation | Not finalized |
| Backend API | NestJS | Intended |
| Monorepo orchestration | Turborepo | Intended |
| Linting | Oxlint | Intended |
| Formatting | Oxfmt | Intended |
| Build tooling | Vite and/or Turbopack according to framework support | Must be validated |

Do not assume the additional two platforms are definitely required until the user confirms their product responsibilities, audiences, and deployment needs.

Do not invent names such as `storefront`, `portal`, or `marketing` as settled product requirements. Use neutral placeholders until product ownership is confirmed.

## 1.2 Framework selection is an explicit architecture decision

The admin framework has not been selected. Do not silently choose Next.js or TanStack Start.

Investigate the actual requirements and current framework capabilities, including:

- Routing and nested layouts.
- Server rendering and streaming.
- Server functions/actions and their trust boundaries.
- Authentication and session integration.
- Authorization integration.
- Data loading and mutation patterns.
- API consumption and caching.
- Forms and validation.
- SEO and metadata requirements.
- Internationalization.
- File uploads.
- Real-time updates.
- Deployment targets and runtime constraints.
- Observability.
- Testing ecosystem.
- Build performance and developer experience.
- Compatibility with shared UI and contracts.
- Long-term maintenance and upgrade policy.

Present a comparison grounded in current official documentation and a small proof of concept if necessary. Record the decision in an ADR.

**Do not choose a framework because it is fashionable or because another app already uses it.** Standardize where it reduces meaningful cost, not where it removes useful platform differences.

## 1.3 Vite and Turbopack are not interchangeable global switches

Do not force Vite and Turbopack into every app.

- Use the build/dev system supported by each chosen framework and its official integration.
- Use Vite for applications and packages that genuinely use Vite or Vite-based tooling.
- Use Turbopack only where the selected Next.js version and required features support it.
- Do not assume Waku uses either bundler in a way that can be overridden safely.
- Verify Expo's Metro requirements; do not replace Metro with Vite or Turbopack.
- Keep Turbo as the monorepo task orchestrator. Turbo is not the application bundler.

Document actual build graph, cache inputs, outputs, environment dependencies, and task dependencies.

# 2. Architectural Outcomes

The repository must provide:

1. Clear application ownership.
2. Clear bounded-context ownership.
3. Explicit dependency direction.
4. A backend that owns business rules.
5. Contracts that are safe to share across runtimes.
6. CQRS without unnecessary physical separation.
7. Tenant isolation that fails closed.
8. Independent app deployment where required.
9. Reproducible local development and CI.
10. Agent-sized work boundaries and reliable handoffs.
11. Automated architecture fitness checks.
12. Documentation that reflects actual implementation.
13. Minimal cross-app coupling.
14. No speculative package proliferation.

# 3. Foundational Architecture Decisions

## 3.1 Start with a NestJS modular monolith

The default backend deployment unit is one NestJS application containing explicitly bounded modules.

A bounded context is a model and ownership boundary. It is not automatically a microservice, package, database, or deployment unit.

Extract a service only when evidence supports the operational and organizational cost, such as:

- Independent scaling needs that cannot be met adequately inside the monolith.
- Independent availability or failure isolation requirements.
- Distinct security or compliance boundary.
- Separate release cadence and ownership.
- Materially different runtime or resource profile.
- A stable integration contract and clear data ownership.
- Operational maturity to deploy, observe, secure, and recover it independently.

Do not create microservices merely because the code has domain modules.

## 3.2 DDD is about business ownership, not folder decoration

Do not create `domain/`, `application/`, and `infrastructure/` folders and then place unrelated code inside them.

For every bounded context, identify:

- Business purpose.
- Ubiquitous language.
- Context owner.
- Aggregates and invariants.
- Commands and use cases.
- Queries and read models.
- Domain events.
- Integration events.
- Policies.
- Persistence ownership.
- External dependencies.
- Public contracts.
- Context relationships.

Use DDD depth proportionate to domain complexity. A simple CRUD reference-data area may not need elaborate aggregates and factories. A high-risk financial, identity, entitlement, or tenant lifecycle area may require stronger modelling.

## 3.3 CQRS is a responsibility separation, not a mandatory infrastructure split

Default to logical CQRS:

- Commands express intent and change state.
- Queries return purpose-built read results and do not mutate state.
- Domain rules remain in the domain model.
- Application handlers orchestrate use cases.
- Persistence can use the same PostgreSQL database.
- Read models can be direct projections until measured requirements justify more.

Do not introduce separate databases, event sourcing, Kafka, or distributed read replicas merely to claim CQRS.

Use NestJS CQRS package only when it provides a concrete benefit and fits the project's conventions. Plain application services/handlers are acceptable if they preserve explicit command/query boundaries.

## 3.4 Frontends are consumers, not business-rule owners

Frontend applications own:

- Presentation.
- Navigation and route composition.
- Interaction state.
- Client-side validation for usability.
- Server-state caching.
- Platform-specific UX.
- Composition of backend capabilities.

The NestJS backend owns:

- Authorization decisions.
- Business invariants.
- Tenant resolution and enforcement.
- State transitions.
- Durable workflows.
- Data ownership.
- Security-sensitive validation.
- Transaction boundaries.

A frontend may hide or disable controls based on capabilities, but the backend must independently enforce authorization.

## 3.5 Shared packages are contracts and reusable capabilities

A package is justified when it has:

- A clear owner.
- A stable purpose.
- A documented public API.
- A supported runtime set.
- A defined dependency policy.
- Tests appropriate to its role.
- Actual consumers or a compelling near-term need.

Do not create `packages/shared` as a universal dumping ground.

# 4. Monorepo Topology

Use this as the starting point for discussion, not an instruction to create every directory immediately.

```text
.
├── apps/
│   ├── api/                         # NestJS backend composition root
│   ├── admin/                       # Administrative web application
│   ├── mobile/                      # Expo application
│   ├── docs/                         # Waku documentation application
│   ├── web-[platform-a]/             # Name after product discovery
│   └── web-[platform-b]/             # Name after product discovery
│
├── packages/
│   ├── contracts/                    # Public transport/API contracts
│   ├── api-client/                   # Typed client for backend contracts
│   ├── auth-client/                  # Runtime-safe auth integration primitives
│   ├── authorization-contracts/      # Capability/decision DTO contracts only
│   ├── design-tokens/                # Platform-neutral tokens
│   ├── ui-web/                       # Web-only reusable UI, if justified
│   ├── ui-mobile/                    # Native-only reusable UI, if justified
│   ├── config/                       # Shared validated config primitives only
│   ├── observability/                # Runtime-specific observability adapters
│   └── [other justified packages]/
│
├── tooling/
│   ├── oxlint/
│   ├── oxfmt/
│   ├── typescript/
│   ├── scripts/
│   └── architecture-tests/
│
├── docs/                             # Repository engineering documentation
│   ├── architecture/
│   ├── decisions/
│   ├── bounded-contexts/
│   ├── operations/
│   └── initiatives/
│
├── rules/                            # Authoritative AI engineering rulebook
├── turbo.json
├── pnpm-workspace.yaml
├── package.json
├── tsconfig.base.json
└── README.md
```

## 4.1 Do not mirror every app's entire source tree into packages

Apps should not become thin shells that import an enormous shared application framework.

A platform app can own substantial route, layout, server-rendering, and interaction composition. Share only stable capabilities with clear multi-consumer value.

## 4.2 Do not put backend domain code in generic workspace packages by default

A backend bounded context normally belongs inside `apps/api` while the backend is a modular monolith.

Extract a context into a workspace package only if there is a concrete need for independent testing, reuse, or packaging and its dependency boundary can be enforced. Do not share domain entities with browser or mobile apps just to avoid writing API contracts.

# 5. Backend Structure — NestJS Modular Monolith

The backend structure must make bounded-context ownership visible and enforceable.

A reference shape:

```text
apps/api/
├── src/
│   ├── main.ts
│   ├── app.module.ts
│   ├── bootstrap/
│   │   ├── configure-http.ts
│   │   ├── configure-validation.ts
│   │   └── configure-observability.ts
│   │
│   ├── platform/
│   │   ├── configuration/
│   │   ├── database/
│   │   ├── tenancy/
│   │   ├── identity/
│   │   ├── authorization/
│   │   ├── messaging/
│   │   ├── observability/
│   │   ├── health/
│   │   └── security/
│   │
│   ├── contexts/
│   │   ├── [context-name]/
│   │   │   ├── domain/
│   │   │   │   ├── aggregates/
│   │   │   │   ├── entities/
│   │   │   │   ├── value-objects/
│   │   │   │   ├── events/
│   │   │   │   ├── policies/
│   │   │   │   ├── services/
│   │   │   │   ├── repositories/
│   │   │   │   └── errors/
│   │   │   │
│   │   │   ├── application/
│   │   │   │   ├── commands/
│   │   │   │   │   └── [use-case]/
│   │   │   │   │       ├── [use-case].command.ts
│   │   │   │   │       ├── [use-case].handler.ts
│   │   │   │   │       └── [use-case].result.ts
│   │   │   │   ├── queries/
│   │   │   │   │   └── [use-case]/
│   │   │   │   ├── services/
│   │   │   │   ├── ports/
│   │   │   │   ├── event-handlers/
│   │   │   │   └── policies/
│   │   │   │
│   │   │   ├── infrastructure/
│   │   │   │   ├── persistence/
│   │   │   │   ├── messaging/
│   │   │   │   ├── integrations/
│   │   │   │   └── repositories/
│   │   │   │
│   │   │   ├── presentation/
│   │   │   │   ├── http/
│   │   │   │   │   ├── controllers/
│   │   │   │   │   ├── dto/
│   │   │   │   │   └── mappers/
│   │   │   │   └── consumers/
│   │   │   │
│   │   ├── index.ts                 # Deliberate public module API, if needed
│   │   └── [context].module.ts
│   │
│   ├── composition/
│   │   ├── context-modules/
│   │   └── integration-wiring/
│   │
│   └── shared-kernel/               # Only genuinely shared domain concepts
│
├── test/
└── project-specific config
```

This is a conceptual shape. Adapt it to the actual NestJS module structure and the chosen persistence and messaging technologies.

## 5.1 Context naming and ownership

Use business language, not technical categories.

Prefer `billing`, `identity`, `catalog`, `orders`, `membership`, or `tenant-management` only when those are actual business capabilities in the product.

Avoid context names such as:

- `common`
- `misc`
- `helpers`
- `base`
- `data`
- `business`
- `services`

A context owns its domain model, application use cases, persistence mapping, and policies. Other contexts must not reach into its internal folders.

## 5.2 Domain layer

The domain layer:

- Contains business invariants and behaviour.
- Must not depend on NestJS, Prisma, HTTP, queues, Redis, or framework decorators.
- Must not import transport DTOs or persistence records.
- Must not perform network or database I/O.
- Must not publish external messages as a constructor side effect.
- Uses explicit domain types where they add meaningful safety.
- Uses immutable domain events as facts.
- Keeps aggregates small and transaction boundaries explicit.

Do not create entities for every database table. Model business behaviour, not schema decoration.

## 5.3 Application layer

The application layer:

- Coordinates use cases.
- Defines command and query handlers.
- Defines ports needed by the use case.
- Owns transaction orchestration where appropriate.
- Invokes domain behaviour.
- Enforces application-level authorization policies through explicit interfaces.
- Coordinates domain event collection and durable publication.
- Does not contain transport-specific concerns.

Keep one handler per use case where it improves clarity. Avoid generic mega-handlers and command buses used as indirection without value.

## 5.4 Infrastructure layer

Infrastructure implements application/domain ports:

- Database repositories and query implementations.
- External provider adapters.
- Message publishers and consumers.
- Cache adapters.
- Object storage.
- Email and notification providers.
- Search adapters.

Infrastructure must not become the owner of business policy. Explicitly map persistence records to domain objects and transport contracts.

## 5.5 Presentation layer

Controllers and transport adapters must be thin:

- Parse and validate input at the boundary.
- Authenticate the request.
- Establish trusted request context.
- Invoke an application use case.
- Map results to public response contracts.
- Translate known application errors to transport errors.

Do not place domain rules, direct database orchestration, tenant authorization, or complex workflows in controllers.

# 6. Bounded Context Design and Inter-Context Communication

## 6.1 Context map before folder creation

For every new context, document:

- Name and business purpose.
- Owning team or maintainer.
- Ubiquitous language.
- In-scope behaviours.
- Out-of-scope behaviours.
- Owned aggregates and data.
- Commands and queries exposed.
- Domain events emitted.
- Integration events published.
- Other contexts consumed.
- Public application interfaces.
- Transaction boundary.
- Security and tenant rules.

## 6.2 No cross-context database ownership violations

A context must not directly mutate another context's tables or repository implementation.

When context A needs behaviour owned by context B:

- Use a public application interface for synchronous in-process interaction, or
- Use a versioned integration contract for asynchronous interaction.

Read-only projections may be built for query needs, but their ownership and freshness guarantees must be explicit.

## 6.3 Avoid circular context dependencies

Context dependency graphs must be acyclic.

If A depends on B and B depends on A, stop and reassess ownership. Possible remedies include:

- Move a genuinely shared concept to a carefully governed shared kernel.
- Introduce an application-level orchestration owner.
- Use an event-driven integration contract.
- Redefine the context boundary.

Do not solve cycles with NestJS `forwardRef()` as the default architecture.

## 6.4 Shared kernel discipline

A shared kernel is exceptional and small. It must contain concepts whose meaning and ownership are genuinely shared.

Do not put every common type, helper, enum, DTO, or database model in a shared kernel.

# 7. CQRS Rules

## 7.1 Commands

A command:

- Expresses an intention to change state.
- Has a clear business name.
- Is immutable after construction.
- Has one clear handler/use case.
- Validates input at appropriate boundaries.
- Enforces authorization and tenant scope.
- Protects invariants inside the owning aggregate/context.
- Defines transaction and idempotency behaviour where required.
- Returns a minimal result, not an entire persistence entity.

Examples are illustrative only: `CreateWorkspace`, `InviteMember`, `SuspendSubscription`, `ApproveOrder`.

Do not name commands `UpdateData`, `ProcessRequest`, or `HandleThing` when a business intention is available.

## 7.2 Queries

A query:

- Does not mutate state.
- Has a consumer-oriented name.
- Returns a purpose-built read model.
- Defines pagination, sorting, filtering, and consistency semantics.
- Applies tenant and authorization constraints.
- Uses allowlists for sortable/filterable fields.
- Avoids exposing persistence records directly.

Queries may use optimized SQL projections without loading aggregates when no domain behaviour is required.

## 7.3 Handler rules

Handlers should be short enough to understand and should orchestrate rather than become domain models.

Do not place business invariants in handlers merely because the handler is where the use case starts.

Avoid generic handler frameworks, reflection-heavy registries, and abstraction layers that obscure the flow.

## 7.4 Domain events versus integration events

A domain event is an internal fact meaningful within a bounded context.

An integration event is a stable, versioned message published across a context or system boundary.

Do not publish internal domain objects as public integration contracts.

Do not assume that dispatching an in-process event guarantees durable delivery.

For durable external publication, evaluate the transactional outbox pattern. Define retries, idempotency, ordering expectations, dead-letter handling, schema evolution, and observability.

## 7.5 CQRS does not require event sourcing

Do not introduce event sourcing unless the business genuinely requires historical reconstruction, temporal audit, or event-native workflows and the team accepts the operational complexity.

# 8. Multi-Tenancy and Tenant Isolation

Multi-tenancy is a security property, not merely a `tenantId` column.

**The default must be fail-closed tenant isolation.** A missing, invalid, or ambiguous tenant context must never silently become an unrestricted query.

## 8.1 Decide the tenant model before implementation

Interrogate the user about:

- Tenant entity and lifecycle.
- Whether a user can belong to multiple tenants.
- Tenant membership roles.
- Parent/child organizations and branches.
- Platform administrators versus tenant administrators.
- Tenant discovery and switching.
- Tenant-specific domains or subdomains.
- Tenant provisioning and suspension.
- Shared versus isolated data requirements.
- Tenant deletion, export, retention, and legal boundaries.
- Cross-tenant support and break-glass access.
- Whether tenant-owned resources can be shared externally.

Do not assume that user identity and tenant identity are the same thing.

## 8.2 Trusted tenant resolution

Tenant context must be resolved from trusted, validated evidence such as:

- A verified hostname/domain mapping.
- A server-side authenticated membership selection.
- A validated API credential bound to a tenant.
- A trusted internal service identity.

A client-supplied `tenantId` is not proof of access.

A token claim alone is not sufficient authorization to access a tenant if membership, status, or policy can change. Validate current membership or use a deliberate revocation/cache strategy.

## 8.3 Explicit request context

Create a well-defined request/application context containing the authenticated principal, effective tenant, correlation/trace identifiers, and relevant authorization context.

Rules:

- Tenant context must be explicit at application boundaries.
- Do not hide tenant selection in arbitrary global mutable state.
- Avoid request-scoped dependency injection as a blanket solution if it creates unnecessary performance cost.
- Ensure async context propagation is tested.
- Ensure queue consumers establish context explicitly.
- Ensure scheduled jobs have an explicit system or tenant execution scope.

## 8.4 Tenant-aware data access

Every tenant-owned read and write must be scoped.

Review:

- Direct queries.
- Repository methods.
- Joins and nested relations.
- Aggregations and reports.
- Search indexes.
- Exports.
- Cache keys.
- Object storage paths.
- Background jobs.
- Webhooks.
- Notifications.
- Audit records.
- Database uniqueness constraints.

A query that fetches by resource ID alone is unsafe when the resource is tenant-owned. Scope by tenant and enforce ownership/authorization.

## 8.5 Tenant-aware writes and relationships

- Derive tenant ownership from trusted context or validated parent ownership.
- Do not trust a body-supplied tenant ID.
- Prevent linking a record from tenant A to a record owned by tenant B.
- Enforce tenant-aware uniqueness in database constraints where appropriate.
- Handle uniqueness races as expected concurrency outcomes.
- Ensure nested create/update operations cannot bypass tenant scope.

## 8.6 Database isolation and RLS

Evaluate PostgreSQL Row-Level Security where PostgreSQL is used and where the threat model benefits from database-enforced defense in depth.

If RLS is adopted:

- Document the policy model in an ADR.
- Use least-privilege runtime roles.
- Do not run the application as a superuser or a role that bypasses RLS.
- Set tenant context transaction-locally.
- Ensure pooled connections cannot leak session state between tenants.
- Test with the real runtime role.
- Test missing tenant context and cross-tenant attempts.
- Ensure migrations and administrative jobs have explicit roles and policies.
- Keep policy generation/source-of-truth rules documented.
- Never assume RLS replaces application authorization.

Do not add RLS mechanically without understanding transaction semantics and connection pooling.

## 8.7 Cache and object storage isolation

Tenant identity must be part of tenant-scoped cache keys and invalidation logic.

Object storage access must enforce tenant ownership through server-authorized object keys or metadata. Do not rely on unguessable paths as authorization.

Signed URLs must have bounded expiry and appropriate scope.

## 8.8 Background jobs and messaging

Every tenant-scoped job must carry an explicit tenant reference and validated execution context.

Consumers must:

- Validate message schema and version.
- Establish tenant context before tenant data access.
- Verify that the referenced tenant and resource relationship is valid.
- Be idempotent where redelivery is possible.
- Avoid trusting message tenant IDs as authorization proof.
- Clear or isolate context between messages.
- Emit tenant-aware, privacy-safe observability fields.

System-wide jobs must use a distinct, explicit system execution mode. Do not represent system access as an arbitrary tenant.

## 8.9 Platform administrators and break-glass access

Platform-level access is distinct from tenant membership.

Define:

- Who can perform platform-wide operations.
- Which operations require elevated authorization.
- Whether reason codes and approvals are required.
- How access is audited.
- How impersonation is represented.
- How cross-tenant support is constrained and revoked.

Never make a global admin bypass an invisible default.

## 8.10 Tenant isolation tests

Test at minimum:

- Tenant A cannot read Tenant B's records.
- Tenant A cannot update or delete Tenant B's records.
- Tenant A cannot create relations to Tenant B's resources.
- Missing tenant context fails closed.
- Invalid tenant selection is rejected.
- Tenant switching requires valid membership.
- Background jobs cannot leak context.
- Cache keys do not collide across tenants.
- RLS is tested using the runtime database role if enabled.
- Concurrent operations cannot bypass tenant-aware constraints.

# 9. Application Architecture and Responsibilities

## 9.1 Admin application

The admin app owns administrative UX, route composition, forms, tables, navigation, and platform-specific interactions.

It does not own authoritative business rules or tenant isolation.

Clarify whether it is:

- A platform operator console.
- A tenant organization admin.
- A branch/location admin.
- A combination with distinct permission boundaries.

Do not assume these personas are interchangeable.

## 9.2 Mobile application

Expo owns native navigation, platform capabilities, offline UX if required, secure device storage, push notification presentation, and mobile-specific interactions.

Do not import Node-only modules into mobile runtime packages.

Do not assume browser APIs exist in React Native.

Authentication token/session storage must be selected for mobile threat model; do not blindly reuse web localStorage patterns.

Use shared contracts and platform-neutral logic only where runtime compatibility is verified.

## 9.3 Documentation application

Waku is the intended documentation site framework, subject to version and capability verification.

Separate:

- Public product documentation.
- Developer/contributor documentation.
- Internal engineering documentation.
- Generated API reference.

Do not publish internal ADRs, security runbooks, private operational details, or secrets accidentally.

The docs app should consume stable content and API specifications; it must not become the owner of engineering source-of-truth documents unless that is an explicit content workflow decision.

## 9.4 Additional web applications

Each additional web app needs a product charter before scaffolding:

- Audience.
- Business purpose.
- Authentication model.
- Tenant relationship.
- Public/private route boundaries.
- SEO and rendering needs.
- Data ownership (normally backend).
- Deployment domain and lifecycle.
- Shared design-system requirements.
- Differences from admin and other apps.

Do not create a generic `web` app that accumulates unrelated product surfaces.

## 9.5 Backend API

NestJS is the authoritative backend entry point unless a future ADR explicitly changes this.

Frontend server functions may act as presentation/BFF adapters when justified, but must not duplicate domain behaviour or bypass backend authorization.

# 10. Shared Workspace Package Taxonomy

Packages must be classified by responsibility and runtime.

Potential categories:

| Category | Examples | Restrictions |
|---|---|---|
| Contracts | API schemas, event schemas, pagination contracts | No backend persistence or framework dependencies |
| API client | Typed transport client | No domain policy |
| Design tokens | Colors, spacing, typography tokens | Platform-neutral values |
| Web UI | Web components | Browser/React DOM runtime only |
| Native UI | React Native components | Native runtime only |
| Tooling | Oxlint/Oxfmt/TS configs, scripts | No business logic |
| Observability adapters | Runtime-specific instrumentation | Explicit supported runtimes |
| Pure utilities | Small domain-independent functions | Must have a clear theme and owner |

## 10.1 Contracts package

Contracts may contain:

- Request and response schemas.
- Public enum/value unions.
- Pagination and error envelopes.
- Webhook contracts.
- Integration event schemas.
- Versioned external message schemas.

Contracts must not contain:

- Prisma models.
- NestJS entities.
- Domain aggregates.
- Database repositories.
- Secrets or environment-specific config.
- Server authorization logic.
- Browser-only or Node-only dependencies unless the package is explicitly runtime-scoped.

Use Zod as the runtime contract where that is the established project decision. Derive types from schemas rather than maintaining duplicate interfaces.

## 10.2 API client

The API client should provide typed transport and consistent error handling, but it must not hide important transport semantics or become a second business layer.

Support runtime differences deliberately. A browser client, server-side client, and native client may require distinct adapters around a shared transport contract.

Do not expose server credentials to browser/mobile bundles.

## 10.3 UI packages

Do not force web and native UI into one package when their runtime, accessibility, interaction, or styling models differ materially.

Share design tokens and semantic design decisions where useful. Share components only when a real cross-platform implementation strategy exists and does not degrade either platform.

Low-level components remain data-agnostic. Application/page components own data shaping and feature-specific behaviour.

## 10.4 No dumping-ground packages

Reject packages named `shared`, `common`, `utils`, `helpers`, or `core` unless the package has a narrowly defined and documented purpose. A folder name is not an architecture.

# 11. Dependency Direction and Import Boundaries

## 11.1 High-level dependency model

The intended direction is:

```text
Platform applications
    ↓
Public contracts / API client / runtime-compatible packages
    ↓
NestJS transport and application entry points
    ↓
Application use cases
    ↓
Domain model

Infrastructure implements ports defined inward.
```

This is a conceptual ownership model, not a literal requirement that browser apps import backend source.

## 11.2 Hard rules

- An app must not import source files from another app.
- Frontends must not import NestJS backend internals.
- Browser/mobile code must not import Prisma, database drivers, filesystem, or Node-only infrastructure.
- Domain code must not import framework or infrastructure packages.
- One bounded context must not import another context's private folders.
- Shared packages must not import applications.
- Tooling packages must not import business code.
- No circular package or context dependencies.
- Public package exports must be explicit.
- Avoid giant barrel files that re-export every internal module.

## 11.3 Enforce boundaries

Use package exports, TypeScript project references or path conventions where appropriate, Oxlint restrictions, dependency graph tooling, and architecture tests.

Add CI checks that detect:

- App-to-app imports.
- Forbidden runtime imports.
- Cross-context private imports.
- Dependency cycles.
- Layer violations.
- Package dependency direction violations.

Do not rely on agent instructions alone.

# 12. Agent-Friendly Repository Design

Agent friendliness means an agent can determine the correct owner, permitted edit surface, dependencies, tests, and documentation without loading the entire repository.

It does not mean creating one instruction file per folder or giving every agent unrestricted access.

## 12.1 Root agent entry point

Maintain one concise root entry point (for example, `AGENTS.md` or the repository's chosen agent bootstrap) that:

- Directs agents to `rules/README.md`.
- Requires reading the project profile.
- Explains rule precedence.
- States mandatory discovery and approval gates.
- Points to the architecture map and task workflow.
- Does not duplicate the entire rulebook.

The authoritative reusable rules remain in the root `rules/` directory, consistent with the project's chosen rulebook approach.

## 12.2 Context maps

Maintain machine-readable or concise human-readable maps for:

- Application ownership.
- Bounded contexts.
- Package ownership.
- Dependency direction.
- Public package exports.
- API contract ownership.
- Database schema ownership.
- Events and consumers.
- Tenant-scoped resources.
- Deployment units.

Keep maps generated where reliable, or validate manually maintained maps in CI.

## 12.3 Package and context README

Each meaningful app, package, and bounded context should have a README that answers:

- What does it own?
- What does it explicitly not own?
- Who/what consumes it?
- What are its public entry points?
- What dependencies are allowed?
- What commands test it?
- What invariants must not be broken?
- Which ADRs and docs are authoritative?

Do not create README files for every tiny folder.

## 12.4 Task boundaries for agents

A task handed to an agent must specify:

- Task ID and outcome.
- Owning app/context/package.
- Allowed edit surface.
- Forbidden edit surface.
- Public contracts affected.
- Dependencies and prerequisites.
- Acceptance criteria.
- Tests and verification.
- Documentation updates.
- Whether an ADR or approval is required.

Agents must not independently change shared contracts, tenancy infrastructure, auth foundations, package boundaries, or root tooling without checking ownership and approval requirements.

## 12.5 Parallel agents

Parallelize only work with clear ownership and minimal shared-file contention.

Good candidates:

- Independent application screens consuming an already-approved contract.
- Independent test suites.
- Separate documentation sections with distinct ownership.
- Independent bounded-context tasks after contracts are stable.

Poor candidates:

- Multiple agents editing root manifests.
- Multiple agents changing the same schema.
- Simultaneous auth and tenant-context redesign without a shared decision.
- Parallel implementation before API contracts are agreed.
- Multiple agents editing the same ADR or implementation plan.

One coordinating agent owns integration, task IDs, plan/progress synchronization, conflict resolution, and final verification.

## 12.6 Agent handoff

Every handoff must include:

- Current task and status.
- What was inspected.
- What changed.
- What was verified.
- What remains.
- Open questions and assumptions.
- Relevant paths and ADRs.
- Next exact task ID.

Never rely on conversational memory alone for a long-running initiative.

# 13. Turborepo, Package Manager, and Build Graph

## 13.1 Turbo is orchestration

Turborepo coordinates tasks across workspaces. It does not replace framework bundlers or runtime tooling.

Define task dependencies and outputs intentionally.

Typical task concepts include:

- `build`
- `dev`
- `lint`
- `format:check`
- `typecheck`
- `test`
- `test:unit`
- `test:integration`
- `test:e2e`
- `check`
- `clean`

Use actual scripts and project needs. Do not create scripts that are aliases with no useful behaviour.

## 13.2 Cache correctness

For every cacheable task:

- Declare correct inputs.
- Declare outputs.
- Include relevant environment variables.
- Include config files that affect results.
- Avoid caching tasks with side effects or non-deterministic outputs.
- Ensure generated code is reproducible.
- Verify local and CI cache behaviour.

A wrong cache key is a correctness defect, not merely a performance issue.

## 13.3 Workspace dependency discipline

- Use the selected package manager consistently.
- Use workspace protocol for internal packages where supported.
- Declare every dependency in the package that imports it.
- Avoid relying on accidental hoisting.
- Keep package versions and runtime compatibility explicit.
- Do not create circular workspace dependencies.

## 13.4 Build and development tool selection

For every app, document:

- Framework version.
- Runtime.
- Dev server.
- Bundler.
- Production build command.
- Test runner.
- Type-check command.
- Deployment target.

Validate framework-supported bundler choices against the exact versions in use. Do not make speculative config changes based on another framework's setup.

# 14. Oxlint and Oxfmt Standards

Oxlint is the linting tool and Oxfmt is the formatter in the intended toolchain, subject to version and plugin support verification.

## 14.1 Configuration ownership

Keep root configuration centralized where possible, with small, explicit app-specific overrides only when runtimes genuinely differ.

Do not copy-paste divergent configs into every app.

## 14.2 Rule policy

- Prefer rules that prevent correctness, security, accessibility, and maintainability defects.
- Document intentional exceptions.
- Do not disable a rule globally to fix one local issue.
- Avoid contradictory lint and formatter rules.
- Verify TypeScript, React, React Native, NestJS, and framework plugin coverage.
- Confirm the exact Oxlint version supports every configured rule/plugin.
- Run config validation in CI.

## 14.3 Formatter policy

- One authoritative formatter.
- One committed formatting configuration.
- No competing formatters rewriting the same files.
- CI checks formatting without silently rewriting files.
- Generated files follow a deliberate policy.

# 15. API Contracts and Frontend Integration

## 15.1 Contract ownership

NestJS/backend owns authoritative API behaviour and contract evolution.

Contracts shared with clients must be explicit, validated, and versioned where external compatibility requires it.

Do not let each frontend invent its own interpretation of API payloads.

## 15.2 Contract change process

For every contract change:

1. Identify all consumers.
2. Determine compatibility impact.
3. Update schema and server implementation.
4. Update generated or typed client integration.
5. Update affected apps.
6. Add contract tests.
7. Update docs and changelog where appropriate.
8. Define migration/deprecation strategy for breaking changes.

## 15.3 No shared persistence models

Do not expose database models or ORM types as API contracts.

Map domain/application results to public response schemas.

## 15.4 Validation boundaries

Validate untrusted data at every external boundary: HTTP, webhooks, queue messages, environment configuration, file imports, and external provider responses.

Do not assume TypeScript types validate runtime input.

# 16. Authentication and Authorization Boundaries

Authentication and authorization are cross-cutting capabilities but must have explicit ownership.

Interrogate and decide:

- Identity provider and credential model.
- Web session strategy.
- Mobile token/session strategy.
- Refresh and revocation model.
- Multi-app SSO requirements.
- Tenant membership and tenant switching.
- Platform operator access.
- Role/permission/capability model.
- Resource ownership checks.
- Service-to-service authentication.
- Audit requirements.

Rules:

- Authentication proves identity; authorization decides access.
- Frontend permission checks are UX only.
- Backend enforces every protected operation.
- Tenant membership is not equivalent to a global role.
- Do not put mutable, high-cardinality authorization state into long-lived tokens without a revocation strategy.
- Do not trust a client-supplied role, tenant, or permission.
- Avoid duplicating authorization policy across apps.
- Expose safe capability/decision contracts when frontends need to render conditional UI.
- Audit privileged and cross-tenant actions.

# 17. Data and Persistence Ownership

## 17.1 Database ownership

The backend owns persistence. Each bounded context owns its tables and write rules, even if all contexts share one physical PostgreSQL database.

Do not let frontend apps access the production database directly.

## 17.2 Migrations

- Migrations are reviewed source code.
- Define backward/forward compatibility expectations.
- Consider expand-and-contract for zero-downtime changes.
- Do not rename/drop columns in the same rollout if old app versions still depend on them.
- Include tenant-aware constraints.
- Test migration from realistic prior state.
- Document rollback limitations.
- Keep schema ownership visible.

## 17.3 Transactions

Define transaction boundaries at the use-case/context level.

Do not hold database transactions open while waiting on slow external network calls.

For cross-context or external side effects, evaluate outbox, saga/process manager, or compensating action only when needed. Do not pretend a distributed workflow is one ACID transaction.

# 18. Messaging, Background Jobs, and Integration

Messaging infrastructure must be selected based on actual requirements, not included by default.

For each async workflow define:

- Producer and consumer ownership.
- Message schema and version.
- Delivery semantics.
- Idempotency key.
- Retry policy and backoff.
- Dead-letter behaviour.
- Ordering requirements.
- Timeout and poison-message handling.
- Tenant context.
- Observability.
- Replay and recovery process.

Use a transactional outbox when durable consistency between database state and event publication is required.

Do not publish directly to a broker inside a database transaction and assume atomicity.

Do not add Kafka, RabbitMQ, Redis Streams, or a job framework until the use cases and operational requirements justify them.

# 19. Testing Strategy and Architecture Fitness

## 19.1 Test layers

- Domain unit tests for invariants and state transitions.
- Application tests for use-case orchestration.
- Infrastructure integration tests for repositories and adapters.
- Contract tests for API and message schemas.
- End-to-end tests for critical user journeys.
- Tenant-isolation tests as security tests.
- Architecture tests for dependency rules.
- Migration tests for schema evolution.
- Performance tests for known critical paths.

## 19.2 Architecture tests

Automate checks for:

- No app-to-app source imports.
- No frontend-to-backend-internal imports.
- No domain-to-framework dependencies.
- No cross-context private imports.
- No dependency cycles.
- No forbidden runtime dependencies.
- No unauthorized package dependency direction.
- No unowned workspace package.
- No duplicate contract ownership.

## 19.3 Coverage

Follow the repository's approved coverage policy. Coverage is a signal, not a substitute for meaningful assertions. Do not game thresholds with trivial tests or exclusions.

# 20. Security, Resource, and Runtime Boundaries

Apply the security and resource rules from the root rulebook.

Additionally:

- Treat every app as a separate runtime and trust boundary.
- Do not leak server-only environment variables into browser or native bundles.
- Do not share mutable singleton state across tenants.
- Bound caches, queues, retries, uploads, and in-memory collections.
- Close database, broker, and telemetry connections on shutdown.
- Avoid unbounded event listeners and subscriptions.
- Apply request size, rate, and timeout limits.
- Validate redirects, file types, upload sizes, and external URLs.
- Keep secrets in approved secret management.
- Use least privilege for CI, runtime, and deployment identities.

# 21. Observability and Operations

Define consistent cross-app observability without coupling all runtimes to one implementation.

Capture where appropriate:

- Request/trace correlation.
- Application and environment.
- Bounded context.
- Operation/command/query name.
- Tenant identifier in privacy-safe form.
- Actor or service identity in privacy-safe form.
- Dependency latency.
- Error category.
- Queue/message identifiers.
- Retry count.

Never log secrets, raw tokens, passwords, or unnecessary sensitive payloads.

Define health/readiness semantics, graceful shutdown, deployment checks, and recovery procedures.

# 22. Naming and Folder Rules

Use names that communicate business ownership and responsibility.

Prefer:

- `create-invitation.command.ts`
- `create-invitation.handler.ts`
- `get-tenant-members.query.ts`
- `tenant-membership.aggregate.ts`
- `tenant-id.value-object.ts`
- `postgres-tenant-membership.repository.ts`

Avoid:

- `common.service.ts`
- `base.manager.ts`
- `data.helper.ts`
- `misc.ts`
- `utils.ts` with unrelated functions
- `global.ts`
- `everything.module.ts`

Do not create `index.ts` barrels indiscriminately. Public exports must be deliberate.

# 23. Architecture Documentation Required

Maintain the following authoritative documents, adapting names to existing conventions:

```text
docs/architecture/
├── system-overview.md
├── repository-map.md
├── application-catalog.md
├── bounded-context-map.md
├── dependency-rules.md
├── runtime-and-deployment-model.md
├── data-ownership-map.md
├── tenant-isolation-model.md
├── authentication-and-authorization-model.md
├── api-contract-governance.md
├── async-workflows.md
└── diagrams/
```

Each document must describe actual decisions and implementation. Mark proposed designs as proposed.

Maintain a context README for each implemented bounded context and a package README for each meaningful shared package.

# 24. ADRs Required Before Material Implementation

Evaluate and create ADRs for these decisions where they are not already settled:

1. Admin framework selection: Next.js vs TanStack Start.
2. Additional web platform responsibilities and framework strategy.
3. Waku documentation app boundary and content ownership.
4. NestJS modular monolith structure.
5. Bounded-context map and context dependency policy.
6. CQRS implementation style and whether NestJS CQRS is used.
7. Database and ORM/data-access approach.
8. Tenant model and tenant resolution.
9. PostgreSQL RLS adoption and transaction-local context strategy, if PostgreSQL is selected.
10. Authentication/session strategy across web and native apps.
11. Authorization model and capability contract.
12. API contract/schema strategy.
13. Messaging, jobs, outbox, and event delivery strategy.
14. Shared package and UI package policy.
15. Bundler/dev-server choices per app.
16. Oxlint/Oxfmt configuration and supported plugin policy.
17. Deployment boundaries and environment strategy.

Do not create duplicate ADRs if equivalent accepted decisions already exist. Inspect first.

# 25. Required Interrogation Before Final Architecture

Ask the user about unresolved decisions in focused rounds. Do not ask questions already answered by project files or prior confirmed decisions.

At minimum, establish:

## Product and app boundaries
- What are the exact responsibilities and audiences of admin and the two additional web apps?
- Are they separate products, separate portals, or different personas of one product?
- Are they public, authenticated, or mixed?
- Do they need separate domains, deployment lifecycles, or branding?

## Admin framework
- What are the actual SSR, SEO, routing, server-function, deployment, and operational requirements?
- Is the preference Next.js or TanStack Start based on evidence, or is it still open?

## Backend and data
- Which database and persistence strategy are intended?
- What are the initial bounded contexts?
- What is the expected consistency and transaction model?
- Are there external integrations or async workflows from day one?

## Tenant model
- What is a tenant: company, organization, workspace, account, or another business concept?
- Can users belong to multiple tenants?
- Are there branches, subsidiaries, or tenant hierarchies?
- Is platform administration distinct from tenant administration?
- Is shared-database isolation sufficient, and is RLS required?

## Identity and access
- What identity provider or credential model is intended?
- How should web and mobile sessions work?
- What authorization model is expected?
- Is tenant switching required?

## Operations
- Where will each app and API deploy?
- Are environments and release cycles independent?
- What are the reliability, scale, latency, and observability expectations?
- Which queue/cache/object storage providers are required?

## Agent workflow
- Which agents/tools will be used?
- Are agents allowed to run tests, migrations, and local services?
- Which changes require explicit approval?
- What is the preferred ownership model for parallel agents?

Ask the most consequential unresolved questions first. Do not dump every question at once.

# 26. Architecture Design Deliverables

Before implementation, produce:

1. Architecture summary and explicit non-goals.
2. Application catalog with ownership.
3. Bounded-context map.
4. Context ownership and dependency matrix.
5. Proposed repository tree with rationale for every top-level area.
6. Package catalog with runtime compatibility.
7. Dependency direction diagram.
8. Backend context template.
9. CQRS conventions and event boundaries.
10. Tenant model and tenant-context lifecycle.
11. AuthN/AuthZ boundary model.
12. API contract strategy.
13. Data ownership and migration strategy.
14. Build/dev/test tool matrix per app.
15. Deployment and environment model.
16. Agent ownership and parallelization model.
17. Architecture fitness checks.
18. ADR backlog and proposed decisions.
19. Risks, assumptions, and unresolved questions.
20. Phased implementation plan with atomic tasks.

Do not start creating the complete directory tree before these deliverables have been reviewed.

# 27. Phased Repository Implementation Plan

The following is a suggested phase model. Refine it after interrogation and repository inspection.

## Phase 00 — Discovery and Baseline
### 00.01 — Repository inventory
#### 00.01.01 — Workspace and tooling audit
- Inspect root manifests and lockfile.
- Inspect Turbo pipeline and workspace package manager.
- Inspect existing apps and packages.
- Inspect current lint, format, test, and build commands.
- Record versions and actual compatibility.

#### 00.01.02 — Architecture and documentation audit
- Inspect existing architecture, ADRs, rules, and project profile.
- Identify contradictions, duplication, stale docs, and missing ownership.
- Record verified facts separately from assumptions.

### 00.02 — Product and platform interrogation
#### 00.02.01 — Application charters
- Confirm admin and additional app audiences.
- Confirm public/private route boundaries.
- Confirm domains and deployment needs.
- Confirm shared versus distinct UX.

#### 00.02.02 — Backend and tenant requirements
- Confirm initial bounded contexts.
- Confirm tenant model and hierarchy.
- Confirm identity, authorization, data, and integration requirements.

### 00.03 — Framework and tooling evaluation
#### 00.03.01 — Admin framework comparison
- Compare Next.js and TanStack Start against confirmed requirements.
- Verify current official documentation and exact-version capabilities.
- Build a small proof of concept only if material uncertainty remains.
- Record ADR.

#### 00.03.02 — Build tooling compatibility
- Validate Vite, Turbopack, Metro, Waku, Turbo, Oxlint, and Oxfmt boundaries.
- Produce per-app tool matrix.
- Record ADRs where choices are material.

**Exit criteria:** Product boundaries and material architecture decisions are clear enough to approve the target design.

## Phase 01 — Architecture and Governance
### 01.01 — Context and ownership design
#### 01.01.01 — Context map
- Define initial contexts and responsibilities.
- Identify aggregates, data ownership, and public interfaces.
- Define allowed context dependencies.

#### 01.01.02 — Package map
- Define contracts, clients, tokens, UI, and tooling package responsibilities.
- Reject speculative packages.
- Define runtime compatibility.

### 01.02 — Architecture records
#### 01.02.01 — ADRs
- Draft, review, and accept material ADRs.
- Record rejected alternatives and consequences.

#### 01.02.02 — Architecture documentation
- Create repository map, app catalog, context map, and dependency policy.

**Exit criteria:** Approved architecture, ADRs, and dependency rules exist.

## Phase 02 — Monorepo Foundation
### 02.01 — Workspace foundation
#### 02.01.01 — Root workspace
- Configure package manager and workspace.
- Configure Turbo tasks and cache.
- Configure TypeScript base policy.
- Configure Oxlint and Oxfmt.
- Establish environment and secret handling.

#### 02.01.02 — Architecture enforcement
- Add package boundary checks.
- Add dependency cycle checks.
- Add forbidden import checks.
- Add workspace validation scripts.

### 02.02 — App scaffolding
#### 02.02.01 — Backend
- Establish NestJS bootstrap and platform foundations.

#### 02.02.02 — Web apps
- Scaffold only confirmed web products using the approved framework.

#### 02.02.03 — Mobile
- Establish Expo app with native-safe shared package consumption.

#### 02.02.04 — Documentation
- Establish Waku app and publication boundaries.

**Exit criteria:** Apps build and run independently with documented commands and valid workspace boundaries.

## Phase 03 — Backend Platform Foundations
### 03.01 — Runtime foundation
#### 03.01.01 — Configuration and lifecycle
- Validate environment configuration at startup.
- Implement graceful shutdown and resource lifecycle.
- Establish health/readiness endpoints.

#### 03.01.02 — Observability
- Establish structured logs, traces, metrics, and correlation.

### 03.02 — Identity and tenant context
#### 03.02.01 — Authentication foundation
- Implement approved identity/session boundaries.

#### 03.02.02 — Tenant resolution
- Resolve tenant from trusted evidence.
- Establish explicit request context.
- Fail closed on missing or invalid context.

#### 03.02.03 — Authorization foundation
- Implement backend authorization and audit boundaries.

### 03.03 — Persistence foundation
#### 03.03.01 — Database access
- Implement approved data access strategy.
- Establish migration workflow and transaction policy.

#### 03.03.02 — Tenant isolation
- Implement tenant-aware repository conventions and database protections.
- Add isolation tests before onboarding tenant-owned features.

**Exit criteria:** A protected, tenant-aware vertical slice passes tests with real persistence and runtime roles.

## Phase 04 — First Bounded Context Vertical Slice
### 04.01 — Domain and application
#### 04.01.01 — Domain model
- Implement one confirmed context's invariants and domain tests.

#### 04.01.02 — CQRS use cases
- Implement one representative command and query.
- Define transaction and authorization boundaries.

### 04.02 — Transport and persistence
#### 04.02.01 — API contract
- Define schemas and endpoint behaviour.

#### 04.02.02 — Infrastructure
- Implement repository and explicit mappings.

### 04.03 — Consumer integration
#### 04.03.01 — Web or mobile journey
- Consume the typed API contract.
- Verify auth, tenant context, errors, and UX.

**Exit criteria:** One end-to-end business journey works and demonstrates the architecture without speculative abstraction.

## Phase 05 — Shared Contracts and Client Capabilities
### 05.01 — Contract package
#### 05.01.01 — Public schemas
- Define request, response, error, pagination, and event contracts.

### 05.02 — API clients
#### 05.02.01 — Runtime adapters
- Implement appropriate browser, server, and native transport adapters.
- Prevent server-only secrets from entering client bundles.

### 05.03 — UI and design tokens
#### 05.03.01 — Platform-specific UI boundaries
- Share tokens.
- Create web/native components only where reuse is real.

**Exit criteria:** Multiple consumers use stable public contracts without importing backend internals.

## Phase 06 — Messaging and Background Work (Only If Required)
### 06.01 — Async architecture
#### 06.01.01 — Delivery design
- Define outbox, retries, idempotency, ordering, dead letters, and observability.

### 06.02 — Tenant-safe consumers
#### 06.02.01 — Context lifecycle
- Validate messages and establish/clear tenant context per job.

**Exit criteria:** Async workflow is durable, observable, idempotent where required, and tenant-isolated.

## Phase 07 — Security, Quality, and Architecture Fitness
### 07.01 — Security verification
#### 07.01.01 — Threat and boundary tests
- Test auth, authorization, tenant isolation, secret exposure, and cross-runtime boundaries.

### 07.02 — Automated architecture checks
#### 07.02.01 — CI enforcement
- Enforce dependency rules, cycles, lint, format, type checks, tests, and builds.

### 07.03 — Performance and lifecycle
#### 07.03.01 — Resource checks
- Verify bounded caches, queues, connections, listeners, and graceful shutdown.

**Exit criteria:** Required quality and security gates pass with evidence.

## Phase 08 — Documentation and Operational Readiness
### 08.01 — Developer documentation
#### 08.01.01 — Onboarding
- Document setup, commands, app ownership, package ownership, and feature workflow.

### 08.02 — Operations
#### 08.02.01 — Runbooks
- Document deployment, migration, rollback, monitoring, incident response, and recovery.

### 08.03 — Final architecture review
#### 08.03.01 — Drift audit
- Compare implementation, ADRs, architecture docs, and project profile.
- Resolve or record discrepancies.

**Exit criteria:** Another engineer can onboard, run, test, deploy, and safely extend the system using the docs.

# 28. Definition of Done for Architecture Changes

A structural or architectural task is not done until:

- Ownership is explicit.
- Dependency direction is enforced.
- Runtime compatibility is verified.
- Public exports are intentional.
- Tests cover important behaviour.
- Security and tenant implications are reviewed.
- Docs and ADRs are synchronized.
- Turbo task graph and cache behaviour are correct.
- CI checks the relevant constraints.
- No unrelated apps or packages were coupled accidentally.
- The implementation plan and progress update reflect the completed atomic task.

# 29. Required Change Report

For every architecture-affecting task, report:

1. What changed.
2. Why it belongs in that location.
3. Which application, package, or context owns it.
4. Which dependencies were introduced or removed.
5. Which boundaries were enforced.
6. Which ADRs and docs changed.
7. Which tests and architecture checks ran.
8. What remains uncertain or deferred.

# Red Flags & Anti-Patterns

| Anti-pattern | Why it is dangerous | Required alternative |
|---|---|---|
| One giant `shared` package | Hides ownership and creates coupling | Themed, owned packages |
| Business logic in frontend apps | Rules diverge and can be bypassed | NestJS owns authoritative rules |
| Microservice per bounded context | Adds network and operational complexity | Modular monolith first |
| CQRS with separate DB by default | Adds consistency and operations burden | Logical CQRS first |
| Event sourcing by default | Adds major modelling and operational complexity | Use only for demonstrated need |
| Cross-context table writes | Violates data ownership | Public application or integration contract |
| Cross-app source imports | Couples deployment and builds | Shared public package or API |
| Shared Prisma/domain entities in clients | Leaks persistence and backend internals | Explicit transport contracts |
| Tenant ID trusted from request body | Enables cross-tenant access | Trusted tenant resolution and membership checks |
| Tenant filter omitted in one query | Data disclosure | Tenant-aware repository/query design and tests |
| Global mutable tenant state | Context leakage between requests | Explicit request/job context |
| Queue job without tenant context | Background cross-tenant leakage | Validated tenant execution scope |
| RLS assumed to replace authorization | Database policy is not the whole access policy | Defense in depth |
| `forwardRef()` as architecture | Hides cyclic ownership | Redesign context dependencies |
| One UI package for web and native at all costs | Runtime and UX compromises | Share tokens; separate runtime components |
| Vite/Turbopack forced into all apps | Conflicts with framework toolchains | Per-app verified toolchain |
| Vite used to replace Expo Metro | Unsupported or brittle native setup | Respect Expo's supported bundler |
| Waku treated as a static docs folder | Ignores framework/runtime constraints | Verify Waku capabilities and boundary |
| Every folder gets an agent instruction file | Instruction sprawl and drift | Root rulebook plus ownership READMEs |
| Agents edit shared contracts concurrently | Integration conflicts | Contract owner and coordinated change |
| Generated tree before discovery | Premature architecture | Inspect, interrogate, design, approve |
| Package for every abstraction | Package sprawl | Extract only with real ownership and consumers |

# 31. Final Enforcement Rules

1. Inspect before designing.
2. Interrogate before committing to unresolved product and architecture decisions.
3. Treat the folder tree as a proposal, not a command to scaffold everything.
4. Keep NestJS as the owner of authoritative business rules.
5. Start with a modular monolith unless evidence justifies service extraction.
6. Model bounded contexts around business ownership.
7. Keep CQRS logical unless physical separation is justified.
8. Enforce tenant isolation in every data path, including jobs, caches, files, and reports.
9. Never trust a client-supplied tenant identifier as authorization.
10. Enforce dependency direction through tooling and CI.
11. Keep app runtimes separate and package compatibility explicit.
12. Do not force one bundler across incompatible frameworks.
13. Do not create speculative shared packages.
14. Give agents clear ownership, edit surfaces, and handoff records.
15. Keep ADRs, architecture docs, implementation plan, and progress synchronized.
16. Update the implementation plan and progress after every completed atomic task.
17. Report facts, assumptions, and proposals separately.
18. Prefer the simplest architecture that satisfies verified requirements.

**The goal is not the most sophisticated monorepo. The goal is a monorepo whose boundaries are obvious, whose rules are enforceable, whose business logic has clear ownership, and whose humans and agents can change it safely.**


## Expanded web platform strategy

The monorepo may contain different web applications with different framework needs. Do not standardize every web app on one framework solely for consistency, and do not adopt multiple frameworks without a concrete product/runtime reason. Framework diversity has real costs in tooling, hiring, testing, shared UI, accessibility and maintenance. Choose per application based on rendering needs, interactivity, SEO, deployment, team capability, ecosystem compatibility and long-term maintenance.

- **Admin / authenticated operational platform:** evaluate Next.js and TanStack Start. TanStack Start is a first-class candidate for type-safe full-stack React or Solid apps. If selected, assess Router, Query, Form, Table, Charts, Virtual, Pacer, Hotkeys, Store, DB, AI, Markdown, Highlight, Devtools, CLI, Intent, Oracles, Config and Redact as separate optional capabilities. The supplied TanStack ecosystem reference is a capability checklist, not a mandate to install all libraries. Verify current release maturity and framework compatibility.
- **Documentation / developer portal:** Waku is an approved candidate when a minimal React Server Components framework fits the content and deployment model. Do not assume Waku APIs are Next.js APIs.
- **SolidJS:** may be used directly for a UI application or as the Solid framework option in TanStack Start when the selected integrations support it. Pin the Solid major version and avoid mixing Solid 1.x and 2.0 patterns.
- **Next.js:** remains supported as a separate application choice; its conventions must not leak into Waku or TanStack Start apps.

Use ADRs to record the framework per app, the reason for selection, rendering model, server/client boundaries, deployment adapter, data fetching/cache strategy, UI library compatibility, and migration/exit costs.

## Cross-platform package boundaries

- Share only framework-neutral domain contracts, schemas, tokens, and utilities when at least two real consumers need them.
- Do not share React components with Solid or React Native components.
- Keep framework-specific UI, router, hooks/signals, and server runtime adapters inside their owning app or a framework-specific package.
- Do not let Next.js server-only modules, Waku server modules, TanStack Start server functions, or Solid runtime modules leak into generic shared packages.
- Backend business capabilities remain owned by the NestJS bounded contexts unless an ADR explicitly assigns ownership elsewhere.


For exact package ownership and framework interoperability rules, follow `01-repository-architecture.md` section **Multi-framework monorepo boundaries**. Framework support in this toolkit does not mean every app must use every framework.
