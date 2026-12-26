# 22 — Glossary

A shared vocabulary for this codebase's domain and architectural terms, per `../05-delivery-documentation-and-operations/14-documentation.md`'s "shared glossary" guidance. When a term below is used anywhere in `rules/` or in code, it means exactly this — if you're tempted to use a different word for the same concept, use the term below instead, and if you need a genuinely new concept, add it here in the same PR that introduces it.

## Architectural terms

**Smart component** — a component (Next.js page/route, Expo screen) that owns data fetching, mutations, and domain-specific transformations. See `../02-platforms-and-technical-stack/03-web-nextjs.md`, `../02-platforms-and-technical-stack/04-mobile-expo.md`.

**Dumb component** (also "low-level component," "presentational component") — a stateless, fully-controlled, data-agnostic component that renders exactly what it's given via props. See `../02-platforms-and-technical-stack/07-ui-system.md`.

**Application service** — orchestrates a use case (e.g. `CancelOrderService`), calling domain/policy logic and a repository. Distinct from a **domain policy**, which encapsulates a single named business rule (e.g. `OrderCancellationPolicy`). See `../02-platforms-and-technical-stack/02-backend-nestjs.md`.

**Repository** — the persistence-access layer, translating between the domain model and Prisma. Never called directly from a controller. See `../02-platforms-and-technical-stack/02-backend-nestjs.md`, `../02-platforms-and-technical-stack/08-database-prisma.md`.

**Contract** — a zod schema in `packages/contracts` defining the shape of data crossing a boundary (API request/response, an event payload). The single source of truth for that shape across every consumer. See `../02-platforms-and-technical-stack/05-contracts-zod-api.md`.

**Boundary** — any point where data enters the system from outside the currently-executing function: an HTTP request, a webhook, a message payload, an environment variable. Every boundary is validated via a zod schema; nothing crossing one is ever treated as trusted without validation. See `../00-governance-and-agent-control/00-non-negotiables.md`, `../02-platforms-and-technical-stack/05-contracts-zod-api.md`.

**Outbox (outbox pattern)** — writing an event to a database table in the same transaction as the business data it describes, so a separate worker can reliably publish it afterward without risking a "DB committed but event never published" inconsistency. See `../02-platforms-and-technical-stack/09-messaging-and-jobs.md`.

**Idempotency key** — a value generated at the point of user intent, used to guarantee a retried request produces the same result as (and never duplicates the effect of) the original request. Mandatory for payment operations. See `../02-platforms-and-technical-stack/09-messaging-and-jobs.md`.

**Soft delete** — marking a record as deleted (`isDeleted: true`, `deletedAt`, `deletedBy`) rather than physically removing it. The default and required behavior for every business entity in this codebase. See `../02-platforms-and-technical-stack/08-database-prisma.md`.

**Race condition** — a bug where two concurrent operations each read a stale state, both decide independently that an action is safe, and both proceed, corrupting shared state in a way neither individually intended. See `../02-platforms-and-technical-stack/08-database-prisma.md`.

**Single point of failure (SPOF)** — any one component whose failure takes down a capability with no fallback/degradation path. This codebase deliberately designs against SPOFs at both the messaging-infrastructure and general-dependency level. See `../02-platforms-and-technical-stack/09-messaging-and-jobs.md`, `../05-delivery-documentation-and-operations/12-observability-and-operations.md`.

**Composition root** — the single place (NestJS's module provider registration) where concrete dependencies are actually constructed and wired together, as opposed to scattered `new` calls throughout business logic. See `21-oop-and-solid-principles.md`.

## Tooling and infrastructure terms

**Turborepo task graph** — the dependency-aware pipeline Turborepo uses to determine what needs to rebuild/retest and in what order, and to cache results. See `01-repository-architecture.md`.

**Workspace protocol** — the package-manager mechanism (`workspace:*`) that resolves an internal package to its local, in-repo source rather than a published version. See `01-repository-architecture.md`.

**Consumer group** (Kafka) — a set of consumers that split a topic's partitions between them for scaled processing; distinct consumer groups each receive their own full copy of every message. See `../02-platforms-and-technical-stack/09-messaging-and-jobs.md`.

**Dead letter (dead-letter queue)** — where a message/job is routed after exhausting its retry policy, for human investigation, rather than being retried forever. See `../02-platforms-and-technical-stack/09-messaging-and-jobs.md`.

**Expand/contract** — a migration strategy for backward-compatible schema changes: add the new shape, deploy code that handles both, migrate, deploy code that only uses the new shape, then remove the old shape. See `../04-quality-testing-and-verification/13-ci-cd-and-quality-gates.md`.

## Security terms

**RBAC (Role-Based Access Control)** — authorization based on a user's assigned role(s).

**ReBAC (Relationship-Based Access Control)** — authorization based on a relationship between the user and the resource (e.g. "manager of the location this resource belongs to"), rather than a flat role. See `../03-security-performance-and-lifecycle/10-security-auth-authorization.md`.

**RLS (Row-Level Security)** — a PostgreSQL feature restricting which rows a given database session can see/modify, used in this codebase as defense-in-depth alongside (never instead of) application-level authorization. See `../03-security-performance-and-lifecycle/10-security-auth-authorization.md`.

**PDPA** — Malaysia's Personal Data Protection Act 2010 (as amended 2024), a privacy law that may apply; confirm which laws apply to the product. See `../03-security-performance-and-lifecycle/10-security-auth-authorization.md`.

**Completion gate** — the mandatory end-of-task check: the repository's verified lint, type-check, test, build, and applicable CI commands must pass after the last edit. See `../04-quality-testing-and-verification/18-definition-of-done.md`.

**Audit log** — the durable, append-only record of every state-changing transaction, distinct from ordinary application logs, capturing org/tenant/user/timestamp/endpoint/request/response/IP/device. See `../03-security-performance-and-lifecycle/10-security-auth-authorization.md`.

## Project-specific process terms

**Definition of Ready** — the checklist a feature must satisfy before implementation begins. See `../05-delivery-documentation-and-operations/15-feature-development-process.md`.

**Definition of Done** — the checklist a feature must satisfy before it's considered complete. See `../04-quality-testing-and-verification/18-definition-of-done.md`.

**Blocking finding** (in code review) — an issue that must be resolved before a PR can merge, as opposed to a non-blocking suggestion. See `../04-quality-testing-and-verification/33-code-review-checklist.md`.

**ADR (Architecture Decision Record)** — a short, numbered document capturing a meaningful architectural decision, its alternatives, and its consequences. See `../05-delivery-documentation-and-operations/14-documentation.md`.

**Bounded context** — one business area with its own model, under `apps/api/src/contexts/<name>/`. Other contexts reach it only through `public-api.ts`.

**Command** — a use case that changes state. It enforces invariants and may emit domain events.

**Query** — a use case that reads a model which is not the aggregate being changed.

**Domain event** — a fact the aggregate recorded, collected and published in the same database transaction.

**Integration event** — a fact another context in this process reacts to after commit.

**Actor context** — who is calling (user or API key, tenant, correlation). Handlers receive it as an argument. It is not read from AsyncLocalStorage in domain or application code.

**Unit of work** — the transaction boundary a handler passes to repositories so several writes commit or roll back together.

## Red Flags & Anti-Patterns

The following failures are especially relevant to this document's subject: **architecture terms**. Apply these checks alongside the detailed rules above.

| What not to do | Why it is wrong | Correct alternative |
|---|---|---|
| Bypass the documented contract or boundary | The rule exists to protect a concrete correctness, security, maintainability, or operational property; bypassing it reintroduces that failure mode. | Follow the documented contract. If it does not fit, identify the conflict, document evidence, and propose a narrowly scoped change to the rule. |
| Copy an example without checking the current project context | Examples can be version-specific or depend on assumptions that do not hold in this repository. | Inspect the project profile, current implementation, dependency versions, and relevant tests before adapting an example. |
| Silence a warning or failure without fixing its cause | Suppression hides evidence and makes future regressions harder to diagnose. | Fix the root cause; if suppression is unavoidable, keep it narrow, explain it, and obtain the required review. |
| Add abstraction, configuration, or tooling without a demonstrated need | Unnecessary machinery increases cognitive load and creates additional failure modes. | Prefer the smallest design that satisfies current requirements; introduce reusable machinery only when a real repeated need is demonstrated. |
| Verify only the happy path | Boundary, failure, permission, lifecycle, and recovery defects remain undetected. | Test the relevant success, invalid, denied, empty, partial, failure, retry, and recovery cases for the change. |
| Claim compliance without evidence | A written rule or agent assertion does not prove the implementation follows it. | Provide concrete code inspection, test output, runtime evidence, or review findings appropriate to the claim. |
