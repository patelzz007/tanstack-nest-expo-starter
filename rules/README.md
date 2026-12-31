## First-party Claude Code skills

Executable workflow skills are maintained in the repository at `.claude/skills/`. Read `.claude/skills/README.md` for the skill catalogue, invocation boundaries and workflow composition. The design briefs in `skill-design-specifications/` are historical specifications; they are not substitutes for the executable skill definitions.

- Use `/ask-engineering` to route an unfamiliar task.
- Use user-invoked orchestrators for explicit multi-step workflows.
- Use model-invoked skills as focused disciplines when relevant.
- Load only the platform-specific skill matching `rules/project-profile.md`.
- Skills do not grant tool permissions or bypass human approval, CI, branch protection or security policy.
- All skills are first-party and independently authored. Never install, vendor, copy or auto-sync third-party skill packs.

Run `pnpm skills` after changing skills.

# AI Engineering Toolkit v14 — Master Index

> **This is the entry point.** Read this file before using any rule. It explains the system from the eagle's-eye view, tells you what to load next, and routes you to the exact specialist guidance. Do not indiscriminately load every document.

## 1. The rulebook in one minute

**First-party ownership:** This toolkit does not require third-party skill packs. Workflow briefs are kept in `skill-design-specifications/`; they are not executable skills. Author any `.claude/skills/` implementation from scratch, following rule 53 and explicit user approval.

This toolkit is a layered engineering operating system for AI agents and human engineers. It is deliberately vendor-neutral, repository-aware, and enforceable.

| Layer | Question it answers | Where to go |
|---|---|---|
| **L0 — Governance** | Who decides, how requirements are clarified, and how an agent must behave | `00-governance-and-agent-control/` |
| **L1 — Architecture** | How the system is divided, how domain ownership works, and how dependencies flow | `01-architecture-and-domain-modeling/` |
| **L2 — Platforms** | How each runtime, framework, data store, and integration is implemented | `02-platforms-and-technical-stack/` |
| **L3 — Cross-cutting engineering** | How security, performance, resource use, and lifecycle are protected | `03-security-performance-and-lifecycle/` |
| **L4 — Quality** | How correctness is tested, reviewed, audited, and proven | `04-quality-testing-and-verification/` |
| **L5 — Delivery** | How work is planned, documented, debugged, operated, and shipped | `05-delivery-documentation-and-operations/` |
| **L6 — Product experience** | How product identity, UI, interaction, and public content are designed | `06-product-design-and-discovery/` |
| **L7 — Reference** | How to learn the codebase and consult examples or audit history | `07-reference-and-onboarding/` |

The layers are not a waterfall. Governance applies to every task; architecture constrains implementation; platform and cross-cutting rules constrain code; quality and delivery prove the result; product rules apply whenever user-facing experience or public content changes.

## 1A. Supported web platform families

The toolkit supports multiple web framework families without pretending they are interchangeable:

- **Next.js** — use its own framework rules and APIs.
- **TanStack Start** — full-stack React or Solid framework powered by TanStack Router; evaluate the wider TanStack libraries individually.
- **Waku** — minimal React framework centered on React Server Components and server/client boundaries; especially suitable for content-first/docs use cases.
- **SolidJS** — fine-grained reactive UI framework; use version-specific Solid 2.0 guidance and choose routing/full-stack integration explicitly.

Do not load every framework rule for every project. The project profile and approved ADR identify the chosen runtime.

## 2. Mandatory reading path — broad to specific

### Step 1 — Always load the control plane

For every task, read these first:

1. `00-governance-and-agent-control/00-non-negotiables.md` — universal engineering constraints.
2. `00-governance-and-agent-control/32-ai-agent-execution-protocol.md` — agent operating protocol.
3. `00-governance-and-agent-control/36-rulebook-portability-and-project-profiles.md` — determine which rules actually apply to this repository.
4. `00-governance-and-agent-control/49-engineering-governance-grill-documentation-adr-plan-progress.md` — interrogate requirements, obtain decisions, maintain hierarchical plans and atomic progress updates.

### Step 2 — Establish repository and domain context

Before proposing structural changes, read:

- `01-architecture-and-domain-modeling/01-repository-architecture.md`
- `01-architecture-and-domain-modeling/50-agent-friendly-turborepo-ddd-cqrs-multitenancy-architecture.md` when the work touches monorepo topology, platform boundaries, or agent discoverability
- `01-architecture-and-domain-modeling/29-domain-driven-design.md` for bounded contexts and domain ownership
- `01-architecture-and-domain-modeling/54-hexagonal-architecture-and-dependency-boundaries.md` for ports, adapters and inward dependency direction
- `01-architecture-and-domain-modeling/55-domain-driven-design-and-hexagonal-integration.md` for how DDD and Hexagonal work together
- `01-architecture-and-domain-modeling/56-selective-cqrs-and-read-models.md` when command/query separation and read models are relevant
- `01-architecture-and-domain-modeling/30-cqrs.md` for the concise CQRS reference
- `01-architecture-and-domain-modeling/31-multi-tenancy-and-tenant-isolation.md` when tenant scope or isolation is relevant

Do not design against an imagined stack. Inspect the actual repository and project profile first. If architecture choices are unresolved, ask, compare trade-offs, and record approved decisions as ADRs.

### Step 3 — Load only the implementation rules that match the task

Use the routing table in section 4. Read the platform rule and its directly relevant contract, data, security, testing, and design rules. For any frontend folder, feature-boundary, route-composition, component-ownership or shared-package change, also read `02-platforms-and-technical-stack/60-frontend-architecture-and-folder-structure.md`. Avoid loading unrelated platform rules.

### Step 4 — Apply cross-cutting controls

Load the security, performance, and lifecycle rules whenever the change touches their respective boundaries. These are not optional merely because the task appears small.

### Step 5 — Verify and report

For meaningful code changes, load the applicable testing and quality rules, the code audit, and the definition of done. For UI changes, also run the design audit. Never claim a check passed unless it was actually executed and its result observed.

## 3. How the toolkit makes decisions

Use this precedence order when instructions appear to conflict:

1. Explicit user-approved project decisions and current ADRs.
2. The repository's actual configuration, implementation, and project profile.
3. Universal non-negotiables and security requirements in this toolkit.
4. Applicable architecture and platform rules.
5. Specialist examples and recommendations.

Do not silently resolve a material conflict. Explain the conflict, impact, options, and recommendation; ask for a decision when approval is required. Never use an example as authority to override a project-specific ADR.

### Rule types

- **MUST / MUST NOT** — mandatory requirement or prohibition.
- **SHOULD / SHOULD NOT** — default; deviations require a reason and documented trade-off where material.
- **MAY** — optional technique.
- **Example / reference** — illustrative, not automatically a project decision.

## 4. Task router — jump directly to the relevant rules

| Work type | Read these rules |
|---|---|
| End-to-end agentic delivery / issue-to-merge workflow | `05-delivery-documentation-and-operations/52-agentic-issue-to-merge-workflow.md`, `05-delivery-documentation-and-operations/53-first-party-skill-authoring-and-ownership.md`, and `skill-design-specifications/` (design briefs only; not installed skills) |
| Any non-trivial task / requirement ambiguity | `00-governance-and-agent-control/49-engineering-governance-grill-documentation-adr-plan-progress.md`, `00-governance-and-agent-control/32-ai-agent-execution-protocol.md` |
| New repository / monorepo / package boundaries | `01-architecture-and-domain-modeling/01-repository-architecture.md`, `01-architecture-and-domain-modeling/50-agent-friendly-turborepo-ddd-cqrs-multitenancy-architecture.md` |
| Hexagonal Architecture / ports / adapters / dependency inversion | `01-architecture-and-domain-modeling/54-hexagonal-architecture-and-dependency-boundaries.md`, `01-architecture-and-domain-modeling/55-domain-driven-design-and-hexagonal-integration.md`
| Unified DDD + Hexagonal + CQRS design | `01-architecture-and-domain-modeling/54-hexagonal-architecture-and-dependency-boundaries.md`, `01-architecture-and-domain-modeling/55-domain-driven-design-and-hexagonal-integration.md`, `01-architecture-and-domain-modeling/56-selective-cqrs-and-read-models.md`
| DDD / bounded contexts / domain ownership | `01-architecture-and-domain-modeling/29-domain-driven-design.md`, `01-architecture-and-domain-modeling/21-oop-and-solid-principles.md` |
| CQRS / commands / queries / event-driven boundaries | `01-architecture-and-domain-modeling/30-cqrs.md`, `01-architecture-and-domain-modeling/29-domain-driven-design.md`, `02-platforms-and-technical-stack/09-messaging-and-jobs.md` |
| Multi-tenancy / tenant isolation / RLS / authorization | `01-architecture-and-domain-modeling/31-multi-tenancy-and-tenant-isolation.md`, `03-security-performance-and-lifecycle/10-security-auth-authorization.md`, `03-security-performance-and-lifecycle/41-security-hardening.md` |
| NestJS backend | `02-platforms-and-technical-stack/02-backend-nestjs.md`, `02-platforms-and-technical-stack/05-contracts-zod-api.md`, `02-platforms-and-technical-stack/08-database-prisma.md`, `03-security-performance-and-lifecycle/10-security-auth-authorization.md`, `04-quality-testing-and-verification/11-testing-vitest.md` |
| Next.js web | `02-platforms-and-technical-stack/03-web-nextjs.md`, `02-platforms-and-technical-stack/06-tanstack-state-forms-tables.md` when applicable, `02-platforms-and-technical-stack/07-ui-system.md`, `06-product-design-and-discovery/35-anti-slop-design-audit.md`; add SEO rule for public routes |
| TanStack Start / full-stack React or Solid app | `02-platforms-and-technical-stack/57-tanstack-start-and-ecosystem.md`, `02-platforms-and-technical-stack/60-frontend-architecture-and-folder-structure.md`, `01-architecture-and-domain-modeling/54-hexagonal-architecture-and-dependency-boundaries.md`, `02-platforms-and-technical-stack/07-ui-system.md`; verify library maturity and framework compatibility before installing ecosystem packages |
| Waku / React Server Components / docs or content site | `02-platforms-and-technical-stack/58-waku-framework.md`, `02-platforms-and-technical-stack/07-ui-system.md`, `06-product-design-and-discovery/44-seo-content-and-search-optimization.md` |
| SolidJS UI / Solid 2.0 | `02-platforms-and-technical-stack/59-solidjs-framework.md`, `02-platforms-and-technical-stack/57-tanstack-start-and-ecosystem.md` when using TanStack Start |
| Expo / React Native | `02-platforms-and-technical-stack/04-mobile-expo.md`, `02-platforms-and-technical-stack/60-frontend-architecture-and-folder-structure.md`, `02-platforms-and-technical-stack/07-ui-system.md`, `04-quality-testing-and-verification/11-testing-vitest.md`, `06-product-design-and-discovery/35-anti-slop-design-audit.md` |
| Zod / API contracts / runtime validation | `02-platforms-and-technical-stack/05-contracts-zod-api.md`, `02-platforms-and-technical-stack/28-runtime-validation.md`, `02-platforms-and-technical-stack/60-frontend-architecture-and-folder-structure.md`, universal non-negotiables |
| Prisma / database / migrations | `02-platforms-and-technical-stack/08-database-prisma.md`, `03-security-performance-and-lifecycle/41-security-hardening.md`, `04-quality-testing-and-verification/11-testing-vitest.md` |
| Redis / Kafka / RabbitMQ / BullMQ / async jobs | `02-platforms-and-technical-stack/09-messaging-and-jobs.md`, `05-delivery-documentation-and-operations/12-observability-and-operations.md`, `03-security-performance-and-lifecycle/19-performance-and-scalability.md`, lifecycle rule when applicable |
| Object storage / uploads | `02-platforms-and-technical-stack/20-object-storage.md`, `03-security-performance-and-lifecycle/41-security-hardening.md` |
| UI system / components / responsive behavior | `02-platforms-and-technical-stack/07-ui-system.md`, `06-product-design-and-discovery/38-design-rules.md`, `06-product-design-and-discovery/51-ux-first-interface-design-and-usability.md`, `06-product-design-and-discovery/47-visual-design-system-and-art-direction.md`, relevant platform rule, `06-product-design-and-discovery/35-anti-slop-design-audit.md` |
| New product UI / dashboard / major redesign | `06-product-design-and-discovery/46-visual-art-direction-and-product-identity.md`, `06-product-design-and-discovery/47-visual-design-system-and-art-direction.md`, `06-product-design-and-discovery/51-ux-first-interface-design-and-usability.md`, `06-product-design-and-discovery/35-anti-slop-design-audit.md` |
| Animation / interaction / gestures / reduced motion | `06-product-design-and-discovery/48-interaction-motion-and-microinteractions.md`, `06-product-design-and-discovery/51-ux-first-interface-design-and-usability.md`, `02-platforms-and-technical-stack/07-ui-system.md`, `06-product-design-and-discovery/35-anti-slop-design-audit.md` |
| Public website content / SEO / metadata / indexing | `06-product-design-and-discovery/44-seo-content-and-search-optimization.md`, `02-platforms-and-technical-stack/03-web-nextjs.md` |
| Security-sensitive change / trust boundary | `03-security-performance-and-lifecycle/10-security-auth-authorization.md`, `03-security-performance-and-lifecycle/41-security-hardening.md`, relevant platform rule |
| Performance / concurrency / capacity / caching | `03-security-performance-and-lifecycle/19-performance-and-scalability.md`, `03-security-performance-and-lifecycle/42-resource-efficiency-and-memory-footprint.md` |
| Timers / listeners / streams / subscriptions / connections / workers / native resources | `03-security-performance-and-lifecycle/43-memory-leaks-lifecycle-and-garbage-collection.md`, `03-security-performance-and-lifecycle/42-resource-efficiency-and-memory-footprint.md` |
| Tests / coverage / regression | `04-quality-testing-and-verification/11-testing-vitest.md`, `04-quality-testing-and-verification/39-testing-coverage-and-quality.md`, `04-quality-testing-and-verification/13-ci-cd-and-quality-gates.md`, relevant platform rule |
| Code review / refactor / simplification | `04-quality-testing-and-verification/33-code-review-checklist.md`, `04-quality-testing-and-verification/34-anti-slop-code-audit.md`, `05-delivery-documentation-and-operations/40-pstack-inspired-engineering-workflows.md` |
| Bug / production incident / root cause | `05-delivery-documentation-and-operations/16-bug-fixing-and-debugging.md`, `05-delivery-documentation-and-operations/12-observability-and-operations.md`, `04-quality-testing-and-verification/34-anti-slop-code-audit.md` |
| Docs / ADRs / implementation plan / progress | `05-delivery-documentation-and-operations/14-documentation.md`, `00-governance-and-agent-control/49-engineering-governance-grill-documentation-adr-plan-progress.md` |
| CI / release / deployment / operations | `05-delivery-documentation-and-operations/12-observability-and-operations.md`, `04-quality-testing-and-verification/13-ci-cd-and-quality-gates.md`, `04-quality-testing-and-verification/18-definition-of-done.md` |
| Design patterns / SOLID / function documentation | `01-architecture-and-domain-modeling/21-oop-and-solid-principles.md`, `01-architecture-and-domain-modeling/45-design-patterns-oop-solid-practical-guide.md` |
| Array index readability | `04-quality-testing-and-verification/27-array-index-readability.md` |

> Paths in the table are relative to the `rules/` directory. A filename without a folder above is in the folder indicated by its numbered rule's category; use the file catalogue below if uncertain.

## 5. Folder map and contents

### `00-governance-and-agent-control/` — how the agent is governed

Universal constraints, prompt contract, execution protocol, portability/profile selection, and requirement-grilling/documentation/ADR/plan/progress governance.

### `01-architecture-and-domain-modeling/` — how the system is shaped

Repository boundaries, agent-friendly monorepo architecture, DDD, CQRS, tenancy, OOP/SOLID, design patterns, vocabulary, and decision trees.

### `02-platforms-and-technical-stack/` — how technology is implemented

NestJS, Next.js, TanStack Start, Expo, shared Zod contracts, frontend folder architecture, TanStack state/data libraries, UI primitives, Prisma, messaging, object storage, and runtime validation.

### `03-security-performance-and-lifecycle/` — how the system remains safe and efficient

Security/authorization, threat hardening, performance/scalability, bounded resource usage, memory footprint, and lifecycle/GC discipline.

### `04-quality-testing-and-verification/` — how correctness is demonstrated

Testing, coverage, CI quality gates, definition of done, code review, anti-slop code audit, anti-patterns, and readability rules.

### `05-delivery-documentation-and-operations/` — how work moves to production

Planning workflow, documentation, ADRs, debugging, observability, operations, and engineering workflow patterns.

### `06-product-design-and-discovery/` — how user-facing products earn their identity

Design rules, product identity, design system, interaction/motion, SEO/content, and anti-slop design audit.

### `07-reference-and-onboarding/` — supporting material

Golden implementations, onboarding, and audit/adoption notes. Consult these to learn or compare; they do not override mandatory rules or ADRs.

## 6. Project profile

Use `project-profile.template.md` to create a repository-specific profile. The profile must identify:

- Actual applications, packages, languages, runtimes, frameworks, and versions.
- Commands for install, lint, typecheck, test, build, migrations, and local CI.
- Architecture, bounded contexts, ownership, dependency direction, and deployment boundaries.
- Authentication, authorization, tenancy, data isolation, and integration decisions.
- Which optional technologies are present, absent, or prohibited.
- Accepted ADRs and known deviations from toolkit defaults.

Never assume that every technology named in this toolkit is installed. A project profile narrows applicability; it does not weaken security or universal non-negotiables.

## 7. Enforcement model

A written rule is not proof of compliance. Prefer executable enforcement:

- Oxlint/ESLint and formatter configuration for mechanical code conventions.
- TypeScript and Zod for static and runtime contracts.
- Unit, integration, end-to-end, architecture, and security tests.
- CI gates for lint, typecheck, tests, build, migrations, and local CI parity.
- Coverage gates and mutation testing for critical logic.
- Visual regression and actual screenshot/state inspection for UI.
- Dependency and secret scanning plus supply-chain controls.

Do not fabricate results, lower gates to make CI green, or claim visual verification without inspecting rendered output.

## 8. Completion standard

Before reporting a task complete:

1. Update the implementation plan and progress log after **every atomic task**, including minor tasks.
2. Keep docs and ADRs aligned with the code that actually exists.
3. Run the repository's applicable verification commands and report exact outcomes.
4. Perform the relevant code/security/design audits.
5. State remaining risks, limitations, skipped checks, and follow-up work honestly.
6. Confirm the applicable definition of done in `04-quality-testing-and-verification/18-definition-of-done.md`.

## 9. Reference catalogue

The numbered rule IDs are stable identifiers. Their folder location expresses their subject area; their number is not a reading sequence.

| ID | Rule | Purpose |
|---:|---|---|
| 00 | [`00-governance-and-agent-control/00-non-negotiables.md`](00-governance-and-agent-control/00-non-negotiables.md) | 00 — Non-Negotiable TypeScript & Code Rules |
| 17 | [`00-governance-and-agent-control/17-ai-agent-prompts.md`](00-governance-and-agent-control/17-ai-agent-prompts.md) | 17 — AI Agent Prompt Contract |
| 32 | [`00-governance-and-agent-control/32-ai-agent-execution-protocol.md`](00-governance-and-agent-control/32-ai-agent-execution-protocol.md) | 32 — AI Agent Execution Protocol |
| 36 | [`00-governance-and-agent-control/36-rulebook-portability-and-project-profiles.md`](00-governance-and-agent-control/36-rulebook-portability-and-project-profiles.md) | 36 — Rulebook Portability & Project Profiles |
| 49 | [`00-governance-and-agent-control/49-engineering-governance-grill-documentation-adr-plan-progress.md`](00-governance-and-agent-control/49-engineering-governance-grill-documentation-adr-plan-progress.md) | 49 — Engineering Governance, Documentation & Execution Standards |
| 01 | [`01-architecture-and-domain-modeling/01-repository-architecture.md`](01-architecture-and-domain-modeling/01-repository-architecture.md) | 01 — Repository Architecture |
| 21 | [`01-architecture-and-domain-modeling/21-oop-and-solid-principles.md`](01-architecture-and-domain-modeling/21-oop-and-solid-principles.md) | 21 — OOP Fundamentals & SOLID Principles |
| 22 | [`01-architecture-and-domain-modeling/22-architecture-terms.md`](01-architecture-and-domain-modeling/22-architecture-terms.md) | 22 — Glossary |
| 23 | [`01-architecture-and-domain-modeling/23-quick-reference-decision-trees.md`](01-architecture-and-domain-modeling/23-quick-reference-decision-trees.md) | 23 — Quick Reference & Decision Trees |
| 29 | [`01-architecture-and-domain-modeling/29-domain-driven-design.md`](01-architecture-and-domain-modeling/29-domain-driven-design.md) | 29 — Domain-Driven Design (generated rulebook, repository-verified) |
| 30 | [`01-architecture-and-domain-modeling/30-cqrs.md`](01-architecture-and-domain-modeling/30-cqrs.md) | 30 — CQRS (generated rulebook, repository-verified) |
| 31 | [`01-architecture-and-domain-modeling/31-multi-tenancy-and-tenant-isolation.md`](01-architecture-and-domain-modeling/31-multi-tenancy-and-tenant-isolation.md) | 31 — Multi-Tenancy and Tenant Isolation (generated rulebook, repository-verified) |
| 50 | [`01-architecture-and-domain-modeling/50-agent-friendly-turborepo-ddd-cqrs-multitenancy-architecture.md`](01-architecture-and-domain-modeling/50-agent-friendly-turborepo-ddd-cqrs-multitenancy-architecture.md) | 50 — Agent-Friendly Turborepo Architecture — NestJS, DDD, CQRS & Multi-Tenancy |
| 45 | [`01-architecture-and-domain-modeling/45-design-patterns-oop-solid-practical-guide.md`](01-architecture-and-domain-modeling/45-design-patterns-oop-solid-practical-guide.md) | 45 — Design Patterns, OOP, SOLID & Function Documentation Guide |
| 02 | [`02-platforms-and-technical-stack/02-backend-nestjs.md`](02-platforms-and-technical-stack/02-backend-nestjs.md) | 02 — NestJS Backend Standards |
| 03 | [`02-platforms-and-technical-stack/03-web-nextjs.md`](02-platforms-and-technical-stack/03-web-nextjs.md) | 03 — Next.js Web Standards |
| 04 | [`02-platforms-and-technical-stack/04-mobile-expo.md`](02-platforms-and-technical-stack/04-mobile-expo.md) | 04 — Expo / React Native Standards |
| 05 | [`02-platforms-and-technical-stack/05-contracts-zod-api.md`](02-platforms-and-technical-stack/05-contracts-zod-api.md) | 05 — Contracts, Zod & API Design |
| 06 | [`02-platforms-and-technical-stack/06-tanstack-state-forms-tables.md`](02-platforms-and-technical-stack/06-tanstack-state-forms-tables.md) | 06 — TanStack Query, Form, Table & Zustand |
| 07 | [`02-platforms-and-technical-stack/07-ui-system.md`](02-platforms-and-technical-stack/07-ui-system.md) | 07 — UI System Standards |
| 08 | [`02-platforms-and-technical-stack/08-database-prisma.md`](02-platforms-and-technical-stack/08-database-prisma.md) | 08 — Database & Prisma Standards |
| 09 | [`02-platforms-and-technical-stack/09-messaging-and-jobs.md`](02-platforms-and-technical-stack/09-messaging-and-jobs.md) | 09 — Kafka, RabbitMQ, BullMQ & Redis |
| 20 | [`02-platforms-and-technical-stack/20-object-storage.md`](02-platforms-and-technical-stack/20-object-storage.md) | 20 — Object Storage (S3 / Firebase Storage) |
| 28 | [`02-platforms-and-technical-stack/28-runtime-validation.md`](02-platforms-and-technical-stack/28-runtime-validation.md) | 28 — Runtime validation (Zod trust zones) |
| 60 | [`02-platforms-and-technical-stack/60-frontend-architecture-and-folder-structure.md`](02-platforms-and-technical-stack/60-frontend-architecture-and-folder-structure.md) | 60 — Frontend Architecture, Folder Structure & Guardrails |
| 10 | [`03-security-performance-and-lifecycle/10-security-auth-authorization.md`](03-security-performance-and-lifecycle/10-security-auth-authorization.md) | 10 — Security, Authentication & Authorization |
| 19 | [`03-security-performance-and-lifecycle/19-performance-and-scalability.md`](03-security-performance-and-lifecycle/19-performance-and-scalability.md) | 19 — Performance & Scalability |
| 41 | [`03-security-performance-and-lifecycle/41-security-hardening.md`](03-security-performance-and-lifecycle/41-security-hardening.md) | 41 — Security Hardening & Secure-by-Default Engineering |
| 42 | [`03-security-performance-and-lifecycle/42-resource-efficiency-and-memory-footprint.md`](03-security-performance-and-lifecycle/42-resource-efficiency-and-memory-footprint.md) | 42 — Resource Efficiency, Small Memory Footprint & Capacity Discipline |
| 43 | [`03-security-performance-and-lifecycle/43-memory-leaks-lifecycle-and-garbage-collection.md`](03-security-performance-and-lifecycle/43-memory-leaks-lifecycle-and-garbage-collection.md) | 43 — Memory Leaks, Resource Lifecycles & Garbage Collection |
| 11 | [`04-quality-testing-and-verification/11-testing-vitest.md`](04-quality-testing-and-verification/11-testing-vitest.md) | 11 — Testing Standards — Vitest |
| 13 | [`04-quality-testing-and-verification/13-ci-cd-and-quality-gates.md`](04-quality-testing-and-verification/13-ci-cd-and-quality-gates.md) | 13 — CI/CD & Quality Gates |
| 18 | [`04-quality-testing-and-verification/18-definition-of-done.md`](04-quality-testing-and-verification/18-definition-of-done.md) | 18 — Definition of Done |
| 25 | [`04-quality-testing-and-verification/25-anti-pattern-catalog.md`](04-quality-testing-and-verification/25-anti-pattern-catalog.md) | 25 — Anti-Pattern Catalog (Do / Don't, Rapid-Fire) |
| 27 | [`04-quality-testing-and-verification/27-array-index-readability.md`](04-quality-testing-and-verification/27-array-index-readability.md) | 27 — Array index readability |
| 33 | [`04-quality-testing-and-verification/33-code-review-checklist.md`](04-quality-testing-and-verification/33-code-review-checklist.md) | 33 — Code Review Checklist |
| 34 | [`04-quality-testing-and-verification/34-anti-slop-code-audit.md`](04-quality-testing-and-verification/34-anti-slop-code-audit.md) | 34 — Anti-Slop Code Audit |
| 39 | [`04-quality-testing-and-verification/39-testing-coverage-and-quality.md`](04-quality-testing-and-verification/39-testing-coverage-and-quality.md) | 39 — Testing Strategy, Coverage & Verification Standard |
| 12 | [`05-delivery-documentation-and-operations/12-observability-and-operations.md`](05-delivery-documentation-and-operations/12-observability-and-operations.md) | 12 — Observability & Operations |
| 14 | [`05-delivery-documentation-and-operations/14-documentation.md`](05-delivery-documentation-and-operations/14-documentation.md) | 14 — Documentation Standards |
| 15 | [`05-delivery-documentation-and-operations/15-feature-development-process.md`](05-delivery-documentation-and-operations/15-feature-development-process.md) | 15 — Feature Development Process |
| 16 | [`05-delivery-documentation-and-operations/16-bug-fixing-and-debugging.md`](05-delivery-documentation-and-operations/16-bug-fixing-and-debugging.md) | 16A — Bug Fixing and Root-Cause Debugging |
| 40 | [`05-delivery-documentation-and-operations/40-pstack-inspired-engineering-workflows.md`](05-delivery-documentation-and-operations/40-pstack-inspired-engineering-workflows.md) | 40 — Pstack-Inspired Engineering Workflows (Vendor-Neutral) |
| 35 | [`06-product-design-and-discovery/35-anti-slop-design-audit.md`](06-product-design-and-discovery/35-anti-slop-design-audit.md) | 35 — Anti-Slop Design Audit |
| 38 | [`06-product-design-and-discovery/38-design-rules.md`](06-product-design-and-discovery/38-design-rules.md) | 38 — Design Rules (Strict Default Profile) |
| 44 | [`06-product-design-and-discovery/44-seo-content-and-search-optimization.md`](06-product-design-and-discovery/44-seo-content-and-search-optimization.md) | 44 — SEO, Content Quality, Search Intent and Discoverability Standards |
| 46 | [`06-product-design-and-discovery/46-visual-art-direction-and-product-identity.md`](06-product-design-and-discovery/46-visual-art-direction-and-product-identity.md) | 46 — Visual Art Direction & Product Identity |
| 47 | [`06-product-design-and-discovery/47-visual-design-system-and-art-direction.md`](06-product-design-and-discovery/47-visual-design-system-and-art-direction.md) | 47 — Visual Design System & Art Direction Implementation |
| 48 | [`06-product-design-and-discovery/48-interaction-motion-and-microinteractions.md`](06-product-design-and-discovery/48-interaction-motion-and-microinteractions.md) | 48 — Interaction, Motion & Microinteraction Engineering |
| 51 | [`06-product-design-and-discovery/51-ux-first-interface-design-and-usability.md`](06-product-design-and-discovery/51-ux-first-interface-design-and-usability.md) | 51 — UX-First Interface Design & Usability Engineering |
| 24 | [`07-reference-and-onboarding/24-golden-reference-implementations.md`](07-reference-and-onboarding/24-golden-reference-implementations.md) | 24 — Golden Reference Implementations |
| 26 | [`07-reference-and-onboarding/26-junior-onboarding-guide.md`](07-reference-and-onboarding/26-junior-onboarding-guide.md) | 26 — Onboarding Guide: Understanding the Codebase in One Sitting |
| 37 | [`07-reference-and-onboarding/37-existing-rulebook-audit.md`](07-reference-and-onboarding/37-existing-rulebook-audit.md) | 37 — Existing Rulebook Audit & Adoption Notes |



## 10. Non-rule files

- `README.md` — this master index and routing guide.
- `CLAUDE.md` (at the archive root) — minimal Claude Code bootstrap that imports this index.
- `PACKAGE-MANIFEST.json` — machine-readable inventory and policy metadata.
- `project-profile.template.md` — template for repository-specific configuration.


## 6. Agentic delivery workflow

For the end-to-end autonomous-but-governed delivery process, read [`05-delivery-documentation-and-operations/52-agentic-issue-to-merge-workflow.md`](05-delivery-documentation-and-operations/52-agentic-issue-to-merge-workflow.md). It defines the canonical loop: grill → spec → tickets → approval → isolated worktree → TDD → implementation → real-artifact verification → independent review → evidence-complete PR → CI monitoring → risk-gated merge → retrospective → automated correction.

Claude Code skills are provided at the repository root under `.claude/skills/`. They are workflow entry points, not permission grants. GitHub permissions, branch protection, required checks, and explicit risk policy remain authoritative.
