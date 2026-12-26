# Domain-Driven Design & Hexagonal Integration

## Purpose and relationship

DDD is the method for discovering and modelling business complexity. Hexagonal Architecture protects that model from outside technology. They are complementary, not alternatives.

- DDD answers: what is the business language, boundary, model, invariant, and ownership?
- Hexagonal answers: which actors interact with the core, which capabilities does the core require, and how are concrete technologies kept outside?
- CQRS answers: should state-changing operations and read operations use different application paths/models?

Use this rule with `54-hexagonal-architecture-and-dependency-boundaries.md` and `56-selective-cqrs-and-read-models.md`.

## Start with business discovery, not folders

Before creating a domain module, identify:

1. The business capability and user outcome.
2. The domain language and terms that must be consistent.
3. The business rules/invariants and who owns them.
4. The lifecycle and state transitions of important concepts.
5. The consistency/transaction boundary.
6. The bounded context and its relationships with other contexts.
7. The external actors and systems involved.

Record material boundary decisions in ADRs. Do not create a bounded context for every noun, database table, team, route, or CRUD resource.

## Tactical modelling

Use the concepts only when their semantics are useful:

- **Entity:** identity and lifecycle matter; behavior belongs with the state it protects.
- **Value object:** immutable value defined by its attributes and validation; use for domain concepts such as Money, EmailAddress, TenantId, or DateRange when they carry rules.
- **Aggregate:** consistency boundary that protects invariants. Keep it small; reference other aggregates by identity and coordinate cross-aggregate work in an application use case/domain service as appropriate.
- **Aggregate root:** the only entry point for modifying the aggregate's protected state.
- **Domain service:** domain policy that does not naturally belong to one entity/value object. It must not become a generic application service or infrastructure wrapper.
- **Domain event:** a meaningful fact that has already occurred in the domain. Do not use events as disguised commands.
- **Repository abstraction:** collection-like persistence boundary for aggregate roots when domain semantics warrant it. It is not a one-to-one interface for every table.
- **Factory:** use when constructing a valid complex aggregate/value object is non-trivial; do not wrap trivial constructors.

## Bounded contexts and modules

Organize code by business capability/bounded context, then by architectural responsibility within that context. Contexts own their models and invariants. Cross-context collaboration occurs through explicit contracts, application-level integration, or messages—not by reaching into another context's internal tables or aggregates.

A modular monolith is a valid default. Do not split into microservices merely because bounded contexts exist. Keep module APIs explicit and prevent circular dependencies.

## DDD + Hexagonal placement

A typical context may look like:

```text
modules/<context>/
  domain/
    aggregates/ entities/ value-objects/ events/ services/ errors/
  application/
    commands/ queries/ use-cases/ ports/
  infrastructure/
    persistence/ messaging/ external-services/ adapters/
  presentation/
    http/ graphql/ webhooks/ consumers/
```

This is a menu, not a mandatory directory template. Start with only the folders required by actual code. Inbound ports may be represented by application use-case interfaces or handlers; outbound ports are owned by the application/domain consumer. Presentation and infrastructure depend inward. Domain never depends outward.

## Cross-context integration

- Prefer explicit published contracts or application-facing interfaces over importing another context's internals.
- Use domain events for facts and integration events for externally published, versioned contracts; distinguish them.
- Use an outbox/inbox or equivalent reliability pattern when delivery guarantees require it; do not add a broker solely to claim event-driven architecture.
- Make consistency expectations explicit: synchronous transaction, eventual consistency, retry, compensation, or saga/process manager.
- Never assume a message is delivered exactly once. Design idempotent consumers and deduplication where needed.

## Multi-tenancy and authorization

Tenant identity and access control are cross-cutting security constraints, not optional repository filters. Resolve trusted tenant context at the inbound boundary, propagate it explicitly through application execution, and enforce isolation at the persistence/security boundary as designed by the project. Do not trust a client-supplied tenant identifier without authorization. Domain modelling may include tenant ownership where it is a genuine business concept, but do not pollute every value object with tenancy metadata.

## When not to use rich DDD

Do not force aggregates, domain events, factories, repositories, or bounded contexts onto a static content page, simple reference-data lookup, or low-complexity CRUD feature. Use the simplest model that preserves correctness and leaves room for demonstrated complexity.

## Red Flags & Anti-Patterns

- Database-first domain: tables are renamed as entities without discovering business behavior; model language, invariants and lifecycle first.
- Aggregate per table: transaction boundaries become meaningless; aggregate around invariants and consistency.
- One giant aggregate: unrelated writes serialize and boundaries blur; split by invariants and reference identities.
- Shared mutable model across contexts: contexts become coupled; define explicit contracts and mappings.
- Domain events for every setter: noise replaces meaningful business facts; emit events only for significant domain occurrences.
- Microservices by default: distributed complexity without a need; begin with modular boundaries unless deployment/ownership/scaling justify separation.
- Framework annotations in domain: business model cannot run independently; keep framework wiring in adapters/composition.
- Tenant ID accepted as authority from request body: isolation is bypassable; derive trusted context and authorize it server-side.
