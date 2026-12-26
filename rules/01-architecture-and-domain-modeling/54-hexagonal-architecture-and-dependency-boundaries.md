# Hexagonal Architecture & Dependency Boundaries

## Purpose

Hexagonal Architecture (Ports and Adapters) protects the application’s business capabilities from databases, UI frameworks, delivery protocols, infrastructure vendors, and third-party APIs. It is a dependency-boundary strategy, not a folder-counting exercise.

Use it with DDD and selective CQRS as complementary tools:

- **DDD** defines business meaning, boundaries, invariants, and ownership.
- **Hexagonal Architecture** defines how the core communicates with external actors and how source dependencies are directed.
- **CQRS** separates state-changing intent from read intent when that separation improves clarity, correctness, or scale.

Read `55-domain-driven-design-and-hexagonal-integration.md` and `56-selective-cqrs-and-read-models.md` with this rule when designing a domain-backed feature.

## The dependency rule

Source-code dependencies point inward toward stable policy. Runtime calls may flow outward through ports, but the core must not import concrete outer-layer details.

```text
Inbound actors / delivery mechanisms
  HTTP controllers · GraphQL resolvers · message consumers · CLI · scheduled jobs
                         |
                         v
              Inbound adapters / entrypoints
                         |
                         v
              Application use cases
              - commands and queries
              - orchestration and transaction boundary
              - authorization coordination
              - outbound port interfaces
                         |
                         v
                    Domain core
              - aggregates and entities
              - value objects and invariants
              - domain services and events
                         ^
                         |
       Outbound adapters implement owned ports
       Prisma · PostgreSQL · Redis · Kafka · email · payment APIs
```

The diagram is conceptual. Do not create a layer or folder solely to match it. A small feature may have fewer files while preserving the same dependency direction.

## Layer responsibilities

### Domain

Owns business policy: invariants, domain state transitions, value objects, domain events, domain errors, and domain services. It MUST NOT import NestJS, Next.js, React, Solid, Expo, Prisma, SQL clients, HTTP types, queue SDKs, cloud SDKs, or transport DTOs.

Domain code should be deterministic and testable without starting a framework or database. It may use stable language/runtime primitives and carefully justified pure libraries, but avoid infrastructure-shaped abstractions.

### Application

Owns use-case orchestration: command/query execution, coordination of domain objects, transaction intent, authorization orchestration, idempotency, and the ports needed to complete a use case.

Application ports normally live beside the use case that needs them. A repository port belongs in the domain only when it is genuinely part of a domain abstraction; do not move every persistence interface into domain by convention.

Application MUST NOT import a concrete ORM client, generated ORM model, HTTP request/response object, framework controller, vendor SDK, or concrete message broker client.

### Inbound adapters

Translate external input into application requests and translate application outcomes into transport-specific responses. Examples: NestJS controllers, GraphQL resolvers, webhook handlers, queue consumers, CLI commands, and framework server functions.

Adapters own transport DTO validation, protocol mapping, status codes, headers, cookies, and serialization. They do not own business invariants or duplicate use-case policy.

### Outbound adapters

Implement application/domain-owned ports using concrete technologies. Examples: Prisma repositories, SQL query adapters, Redis cache adapters, Kafka publishers, email gateways, payment providers, and object storage clients.

Adapters translate vendor-specific errors and data shapes into stable application concepts. Do not leak Prisma error codes, provider SDK types, SQL rows, or broker-specific metadata into the domain.

### Composition root

The composition root wires ports to adapters. In NestJS this is normally module/provider configuration and dependency injection tokens; in other runtimes it may be explicit factories or server bootstrap code. Concrete implementations are selected at the edge. Do not make the domain service locator-aware.

## Port design rules

1. Define a port from the consumer's actual need, not by mirroring a vendor SDK.
2. Keep interfaces narrow and use-case-oriented. Prefer `PaymentAuthorizer` over a generic `PaymentProviderManager` with dozens of methods when only authorization is needed.
3. Return application/domain-owned types, not Prisma records or vendor response objects.
4. Model meaningful failure outcomes explicitly. Translate infrastructure exceptions at the adapter boundary; do not silently swallow them.
5. Do not create an interface for every class. An abstraction is justified when it protects a real boundary, enables a meaningful test seam, supports a real alternative, or isolates volatility.
6. Avoid generic base repositories and universal CRUD ports unless demonstrated domain needs justify them.
7. Keep transaction boundaries explicit. A use case that needs atomic writes must express the required unit-of-work/transaction capability without importing the ORM.
8. Do not make every outbound call a port automatically. Evaluate volatility, testing needs, business criticality, and ownership.

## Persistence and read paths

Write-side persistence should preserve aggregate invariants and transactional consistency. The adapter may use Prisma, SQL, or another persistence technology, but mapping between persistence records and domain objects must be explicit where the model differs.

Read-side queries may use projections, SQL, Prisma queries, or dedicated read adapters. A read model does not need to be forced through aggregate reconstruction. Keep read optimization outside domain policy and ensure tenant scope and authorization are applied before data is exposed.

## Testing strategy

- Domain: fast unit tests with no framework, database, network, or mocks of infrastructure.
- Application: use-case tests with in-memory/fake ports; verify orchestration, authorization decisions, transaction behavior, idempotency, and failure handling.
- Adapter: integration/contract tests against the real technology or a faithful test instance.
- Composition: test that production wiring binds the intended port implementations.
- End-to-end: verify the inbound adapter, auth/tenant context, use case, persistence and observable response together.

Do not mock the domain itself to make application tests pass. Prefer real domain objects and fake only the outside dependencies.

## When to apply

Apply stronger hexagonal boundaries when business rules are meaningful, workflows cross infrastructure, external providers may change, domain behavior needs isolated testing, multiple delivery mechanisms invoke the same use case, or persistence/query complexity threatens to leak into policy.

For a trivial, short-lived CRUD endpoint with no meaningful business policy, use a proportionate structure. Preserve separation of transport and persistence concerns without manufacturing ports, adapters, factories, and folders that add no value.

## Review checklist

- Can domain tests run without framework/database bootstrapping?
- Can the database adapter be replaced without rewriting business rules?
- Are use cases callable from HTTP, jobs, or CLI without copying policy?
- Do application/domain contracts avoid vendor-specific types?
- Are inbound and outbound mappings explicit?
- Is the composition root the only place that selects concrete adapters?
- Are tenant isolation, authorization, transaction and idempotency boundaries preserved?
- Does each abstraction have a demonstrated reason to exist?

## Red Flags & Anti-Patterns

- Domain imports Prisma/NestJS/React/HTTP/Kafka: dependency direction is inverted; move the integration to an adapter and keep domain contracts technology-neutral.
- Application imports generated ORM types: persistence has leaked inward; map records at the adapter boundary.
- Interface-per-class: abstraction without a boundary; add ports only for real volatility, test seams, or ownership needs.
- Generic repository for every table: CRUD ceremony hides use-case needs; create narrow ports or use a direct read adapter.
- Business rules in controllers/repositories: policy is coupled to delivery/persistence; move it to domain or application according to ownership.
- Domain service calling a vendor SDK: core cannot be tested or replaced independently; introduce an outbound port and adapter.
- Folder-shaped hexagon: many empty directories but dependencies still point outward; enforce imports and tests, not folder aesthetics.
- Over-mocking: tests validate mock choreography rather than behavior; use real domain objects and fake only external ports.
