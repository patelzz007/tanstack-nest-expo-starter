# Selective CQRS & Read Models

## Purpose

CQRS separates the model used to express a state change (command) from the model used to answer a read (query). It is an application interaction pattern that can sit inside a DDD + Hexagonal modular architecture.

CQRS is selective. It does not require event sourcing, microservices, Kafka, separate databases, or asynchronous replication.

## Core definitions

- **Command:** an intention to change state. It is named as an action, validated, authorized and handled by one use case. It returns a meaningful outcome/identifier, not a read-model payload by default.
- **Query:** a request for information. It must not change business state. It may use a projection or optimized read adapter.
- **Handler/use case:** application-level orchestration. A class per handler is optional; do not multiply ceremony without a benefit.
- **Read model/projection:** a shape optimized for a specific read experience/report, not necessarily a domain entity or aggregate.

## Decision guide

Use a simple application service/use case when CRUD is straightforward. Introduce explicit command/query separation when one or more conditions are present:

- writes enforce non-trivial invariants or multi-step workflows;
- reads need different joins, projections, filtering, or performance characteristics from writes;
- read and write responsibilities have different authorization/consistency requirements;
- a feature has several inbound adapters invoking the same use case;
- a complex dashboard/report benefits from a purpose-built projection;
- independently testable command/query paths materially improve maintainability.

Do not introduce CQRS solely to match a folder convention or because the project uses a library named Query.

## Transaction and consistency rules

- Commands own an explicit transaction boundary where atomicity is required.
- Validate invariants in the domain model, not only in transport DTOs or database constraints. Database constraints remain essential as a final integrity boundary.
- Queries must enforce tenant scope and authorization before returning data. Never treat a hidden UI field or route filter as access control.
- A command may return an ID or result summary; the UI can issue a separate query for the canonical read model.
- If reads are served from a lagging projection, document the consistency model and provide appropriate UX for pending/stale state.
- Use an outbox for reliable publication of events after commit when required. Do not publish a success event before the transaction commits.
- Idempotency, retries, concurrency control and duplicate delivery must be designed for the actual use case.

## Read models and persistence

Read models can use the same database and Prisma client as writes. They may use direct projections, SQL, materialized views, cache, or another store when evidence justifies it. A read model does not need to reconstruct aggregates. Keep database-specific query logic in outbound adapters and map results to application-owned response models.

Avoid premature separate databases. Measure query plans, data volume, latency, concurrency, and operational cost before introducing a dedicated read store.

## UI and TanStack Query relationship

TanStack Query is a client/server data-fetching and cache synchronization tool; it is not CQRS by itself. A query hook does not automatically create a domain query handler, and a mutation hook does not define a business command. Keep API contracts and application use cases authoritative. Use Query for caching, invalidation, retries, and async UI state where appropriate.

## Testing

- Test command validation, authorization, invariants, transaction behavior and idempotency.
- Test queries for tenant isolation, permission filtering, projection correctness, pagination and sorting.
- Test eventual-consistency states if projections are asynchronous.
- Test adapter SQL/ORM behavior with integration tests for critical paths.

## Red Flags & Anti-Patterns

- CQRS handler for every trivial GET/POST: ceremony without separation value; use simple use cases until complexity appears.
- Separate read/write databases by default: operational and consistency cost without evidence; start with one database.
- Event sourcing assumed: CQRS does not imply event sourcing; add it only for explicit audit/history/replay needs.
- Query endpoint mutates last-viewed/analytics state invisibly: reads are no longer side-effect-free; model tracking as an explicit separate action or infrastructure concern.
- Query cache treated as source of truth: browser cache is not authoritative; backend authorization and persistence remain authoritative.
- Tenant filter only in UI: data leak risk; enforce server-side and in persistence boundary.
- Event published before transaction commit: consumers observe state that may roll back; use after-commit/outbox semantics.
