# 34 — Anti-Slop Code Audit

## 0. Purpose and standard

This is the code-quality audit standard for AI-assisted changes and existing codebases. It is deliberately stricter than a conventional style review.

The objective is not to make code look clever, fashionable, abstract, or architecturally impressive. The objective is to make the code correct, comprehensible, cohesive, testable, secure, operationally safe, and as simple as the requirements allow.

"AI slop" is code that looks plausible and may even compile, but exists without sufficient understanding of the problem, the repository, the domain, or the runtime consequences. It often has polished names and comments while hiding weak design underneath.

The audit must be evidence-based. Do not label code "slop" because it differs from personal taste. Identify a concrete failure mode, maintenance cost, correctness risk, or unnecessary cognitive burden.

**The default posture is skeptical, not hostile.** Assume generated code is untrusted until inspected. Also assume existing human-written code can be poor. Judge the implementation, not its author or origin.



## OOP, SOLID, design-pattern and function-documentation audit

When a change adds or modifies classes, interfaces, abstractions, inheritance or functions, inspect it against `../01-architecture-and-domain-modeling/21-oop-and-solid-principles.md` and `../01-architecture-and-domain-modeling/45-design-patterns-oop-solid-practical-guide.md`. Ask: what concrete problem does each abstraction solve; could a direct function/object/constructor/conditional be simpler; is the named pattern accurately applied; are lifetime, mutability, concurrency, cleanup and tenant boundaries safe; are relevant SOLID principles demonstrated by actual decisions; and do tests verify contracts rather than class shape?

Verify that **every function has a useful documentation comment immediately above its declaration** explaining purpose, contract and why the approach was chosen. Check that comments describe real behavior, side effects, failure semantics and lifecycle obligations rather than restating code. Flag missing, vague, duplicated, stale or misleading documentation. Do not product comment volume; product useful explanations that help a future maintainer recover intent and trade-offs.

## 1. Non-negotiable audit principles

1. Understand behavior before judging implementation.
2. Inspect the changed code and the boundaries it relies on.
3. Trace data from entry point to persistence and external side effect.
4. Identify the owning layer for each rule and responsibility.
5. Prefer the smallest design that satisfies current requirements and credible near-term variation.
6. Do not introduce abstractions for hypothetical future requirements.
7. Do not preserve a bad pattern merely because nearby code uses it.
8. Do not rewrite unrelated code to make the diff aesthetically consistent.
9. Do not claim correctness based only on compilation or happy-path tests.
10. Distinguish objectively defective code from subjective preference.
11. Preserve observable behavior unless the task explicitly changes it.
12. Report uncertainty rather than inventing intent.

## 2. Audit modes

Choose the correct mode and state it in the report.

### Mode A — Diff audit

Review only the changes and the directly affected call paths. This is the default for pull requests and feature work.

### Mode B — Focused subsystem audit

Review a bounded subsystem, such as authentication, queue processing, tenant scoping, payment capture, or a frontend data flow. Trace upstream and downstream dependencies far enough to verify its invariants.

### Mode C — Repository audit

Review architecture and quality across a repository. Establish scope, inspect representative code, sample critical paths, and report coverage limitations. Never imply every file was reviewed if it was not.

### Mode D — Refactoring audit

Find needless complexity and propose behavior-preserving simplification. Do not change behavior as a side effect of "cleanup".

### Mode E — Incident / bug audit

Start from observed behavior, reproduce or establish evidence, identify the violated invariant and root cause, then review adjacent code for the same defect class.

## 3. Required investigation before judgment

Before raising findings:

- Read the root rulebook index and relevant non-negotiables.
- Inspect repository structure, manifests, compiler/linter/test configuration, and the relevant ADRs.
- Identify the actual framework and library versions.
- Read the full relevant function or component, not an isolated line.
- Trace callers, callees, data contracts, persistence, and side effects.
- Inspect existing tests and determine what they genuinely prove.
- Check whether the pattern is deliberate and documented.
- Check whether a supposedly missing abstraction already exists.
- Check whether a "duplicate" is actually independent behavior with different invariants.
- Check whether the code is generated or vendor-owned before proposing edits.

Do not infer runtime behavior from a function name. Verify it from implementation, documentation, tests, or runtime evidence.

## SEO, route and content integrity (when public web content changes)

Read `../06-product-design-and-discovery/44-seo-content-and-search-optimization.md` and verify the technical implementation does not create discoverability defects or expose protected data. Inspect route classification, metadata ownership, canonical generation, robots directives, sitemap inclusion, status codes, redirect behavior, rendering and structured-data data sources. For dynamic routes, verify that invalid, draft, unauthorized and tenant-scoped records cannot leak through `generateMetadata`, Open Graph images, static params, sitemap generation or caching.

Do not treat a metadata object as proof of SEO quality. Content originality, factual accuracy, usefulness and relevance require editorial judgment. Raise technical findings with route-level evidence and content findings only when there is a concrete defect such as duplication, misleading metadata, unsupported claims, broken structure or mismatch with the stated user intent.

## 4. Severity model

| Severity | Meaning | Expected response |
|---|---|---|
| Critical | Exploitable security issue, cross-tenant data leak, irreversible data corruption, payment duplication/loss, or severe outage risk | Block completion; fix or stop and escalate |
| High | Incorrect business behavior, broken invariant, authorization bypass, race condition, data loss, unsafe retry, major architectural boundary violation | Block completion unless explicitly accepted by an accountable owner |
| Medium | Material maintainability, reliability, performance, or testability problem likely to cause defects or slow future work | Fix when in scope; otherwise create a precise follow-up |
| Low | Local readability issue, minor duplication, weak naming, small unnecessary complexity | Fix if directly touched and safe; do not inflate the diff |
| Informational | A trade-off or observation with no demonstrated defect | Explain; do not call it a violation |

Severity is based on impact and likelihood, not how much the reviewer dislikes the code.

## 5. Finding format

Every actionable finding must include:

```text
ID:
Severity:
Location:
Observed behavior / evidence:
Why this is a problem:
Concrete failure mode or maintenance cost:
Expected invariant:
Smallest correct alternative:
Tests or verification needed:
Scope: introduced | pre-existing and directly relevant | unrelated legacy
```

A finding without a location, evidence, and a plausible consequence is an opinion, not an audit finding.

## 6. Audit dimensions

### 6.1 Requirement and behavior integrity

Ask:

- Does the implementation solve the actual requested problem?
- Does it preserve existing behavior outside the requested change?
- Are acceptance criteria observable and testable?
- Are edge cases and failure paths defined?
- Are defaults, nullability, ordering, pagination, and state transitions explicit?
- Does the code silently invent product behavior?
- Does it handle cancellation, timeouts, retries, and partial failure where relevant?

Red flags:
- A large implementation with no traceable acceptance criteria.
- A new feature that changes unrelated behavior.
- "Success" returned before the underlying operation is committed.
- Fallback behavior that silently hides a failed invariant.
- Catch-all error handling that converts failures into empty results or success-shaped values.

### 6.2 Abstraction discipline

An abstraction must earn its existence. Ask:

- Is there more than one real use case, or a stable boundary that justifies one?
- Does it remove meaningful duplication or isolate a volatile dependency?
- Does it make the caller simpler?
- Does it preserve domain language?
- Does it have a small, coherent contract?
- Can a maintainer understand it without tracing five files?
- Is it generic over actual variation, or merely over imagined variation?

Do not use "we might need this later" as proof.

A second caller is evidence, not an automatic requirement. A stable external boundary can justify an abstraction with one caller. Conversely, three copy-pasted lines do not automatically justify a shared helper.

Prefer:
- a local function before a generic utility;
- composition before inheritance;
- a narrow port at a genuine infrastructure boundary;
- explicit data transformations over magic mapper registries;
- direct dependencies over service locators;
- a small cohesive module over a framework inside the framework.

### 6.3 Indirection and navigation cost

Trace a simple operation. Count the conceptual hops needed to understand it.

Red flags:
- Controller -> Facade -> Coordinator -> Manager -> Handler -> Service -> Adapter for a simple operation.
- Generic `execute()` or `process()` methods whose real behavior is hidden in configuration.
- Repositories that only rename Prisma/ORM methods without adding domain meaning.
- Factories that return one concrete implementation and never vary.
- Interfaces with one implementation and no meaningful boundary.
- Wrapper components that forward every prop unchanged.
- Hooks that only rename another hook.
- Utility functions that merely call one native method.
- Deep barrel exports that hide dependency direction.
- Registries or maps used where a direct function call is clearer.

The correct alternative is not "remove every layer". Keep a layer when it owns a distinct responsibility, enforces an invariant, isolates a dependency, or provides a stable seam.

### 6.4 Duplication and source of truth

Identify duplicated:
- business rules;
- validation constraints;
- permission decisions;
- status transition logic;
- constants and configuration;
- API/event contracts;
- derived state;
- formatting rules;
- query filters;
- error mapping.

Not all repetition is bad. Similar-looking code may represent distinct business concepts and should remain separate if merging would couple independent policies.

Red flags:
- Frontend and backend independently encode different validation rules.
- The same authorization check appears in multiple controllers and can drift.
- A schema, DTO, interface, and handwritten type all describe the same payload.
- A status string is repeated as unrelated literals.
- A value is stored in local state even though it is fully derived from props/query data.
- A helper centralizes syntax but not policy, creating a false source of truth.

Correct alternative: establish one authoritative owner for each rule, then expose a typed contract or reusable policy at the appropriate boundary.

### 6.5 TypeScript and runtime validation

Apply `../00-governance-and-agent-control/00-non-negotiables.md`, `../02-platforms-and-technical-stack/05-contracts-zod-api.md`, and `../02-platforms-and-technical-stack/28-runtime-validation.md`.

Audit for:
- `any`, explicit `unknown`, explicit `never`, `z.any()`, `z.unknown()`, and `z.never()` where prohibited by project policy;
- type assertions, non-null assertions, suppression comments, and unsafe compiler escapes;
- duplicated types that should be inferred from Zod;
- broad string/number types where a finite domain exists;
- optional properties used to avoid modeling real states;
- boolean flag combinations that allow impossible states;
- generic parameters that do not express real relationships;
- generics that make a simple function harder to use;
- runtime input trusted without parsing at the boundary;
- repeated parsing of the same trusted value at every internal layer;
- schemas that validate shape but omit business constraints;
- coercion that turns malformed input into plausible values;
- silent fallback values after validation failures.

A type system is not a substitute for runtime validation. Runtime validation is not a substitute for domain invariants. Both must be placed at the correct boundary.

### 6.6 Function and class design

Inspect:
- responsibility cohesion;
- number and kind of reasons a unit changes;
- parameter count and parameter meaning;
- hidden mutation;
- side effects;
- lifecycle ownership;
- state consistency;
- method visibility;
- constructor complexity;
- subclass substitutability;
- dependency direction.

Red flags:
- God services, god hooks, god components, god stores.
- Anemic domain objects when invariants genuinely belong to the entity/aggregate.
- Domain entities that depend on NestJS, Prisma, HTTP, React, or broker clients.
- Classes with one method that only delegate.
- Static utility classes that group unrelated functions.
- Mutable global state.
- Methods that mutate their arguments unexpectedly.
- Constructor injection of many unrelated dependencies.
- Boolean parameters that change the meaning of a method.
- Public setters that allow invalid states.
- Inheritance used only to share a few lines.

Correct alternative: model cohesive responsibilities, make invalid states difficult to represent, and keep side effects at explicit boundaries.

### 6.7 Domain-driven design quality

Use `../01-architecture-and-domain-modeling/29-domain-driven-design.md`.

Audit for:
- bounded contexts defined by business capability rather than folder names;
- ubiquitous language used consistently;
- aggregates protecting actual invariants;
- transaction boundaries aligned with consistency requirements;
- entities and value objects chosen for domain reasons;
- domain services used only when behavior does not naturally belong to an entity/value object;
- domain events representing facts that occurred;
- application services orchestrating use cases without becoming the domain;
- infrastructure details kept outside the domain model.

Red flags:
- Every table becomes an aggregate root.
- Every object becomes an entity.
- Every field gets a value-object wrapper without invariant value.
- A single giant `Shared` or `Common` domain.
- Bounded contexts that share persistence models and internal types indiscriminately.
- Domain events used as internal method calls.
- An aggregate loading an entire tenant or an unbounded collection.
- Business rules hidden in ORM hooks or controllers.
- Repositories returning transport DTOs or ORM records directly into the domain.

Correct alternative: use DDD tactically where business complexity and invariants justify it. A simple CRUD capability can remain simple.

### 6.8 CQRS quality

Use `../01-architecture-and-domain-modeling/30-cqrs.md`.

Audit for:
- commands that express intent and enforce invariants;
- queries that are side-effect free;
- command handlers with one clear use case;
- read models shaped for consumers;
- transaction ownership explicit;
- eventual consistency visible to the user and operator;
- events emitted only after committed facts;
- idempotency and concurrency protection.

Red flags:
- A command/query bus wrapping every method without a real need.
- Separate read/write databases introduced without measured justification.
- Queries mutating state.
- Commands returning giant hydrated aggregates for convenience.
- Events emitted before transaction commit.
- A command handler delegating to another handler.
- CQRS used to disguise a poorly structured CRUD service.
- Read model duplication with no ownership or rebuild strategy.

Correct alternative: adopt CQRS incrementally where read/write needs genuinely diverge. In-process command/query separation may be enough.

### 6.9 Database and persistence quality

Audit for:
- constraints enforcing invariants that must survive concurrent requests;
- transactions scoped to the consistency boundary;
- correct isolation and locking assumptions;
- indexes based on real query patterns;
- bounded query sizes;
- stable pagination;
- tenant scoping at the data boundary;
- explicit deletion/retention semantics;
- safe migrations and backfills;
- exact decimal representation for money;
- query plans for expensive paths.

Red flags:
- Read-then-write checks for unique or inventory constraints without a database guarantee.
- Unbounded `findMany` / list queries.
- N+1 access hidden inside serializers or loops.
- Transactions held open while calling external APIs.
- A transaction used as a magic guarantee across services.
- Soft delete assumed for data that must be physically erased or retained under a different legal policy.
- Indexes added without understanding write cost or selectivity.
- JSON columns used to avoid modeling stable relational data.
- ORM model types leaking across all layers.
- A migration that locks or rewrites a large table without a rollout plan.

Correct alternative: let the database enforce durable invariants, use the ORM as an adapter, and design migrations for the actual production data volume.

### 6.10 Messaging, jobs, and distributed systems

Use `../02-platforms-and-technical-stack/09-messaging-and-jobs.md`.

Audit for:
- correct transport for the problem;
- explicit delivery guarantees;
- idempotent consumers;
- bounded retries with backoff and jitter where appropriate;
- retry classification;
- dead-letter handling and replay procedures;
- message schema versioning;
- ordering assumptions;
- acknowledgement only after durable processing;
- correlation and causation metadata;
- transactional outbox/inbox where required;
- bounded concurrency and backpressure.

Red flags:
- Treating BullMQ, RabbitMQ, and Kafka as interchangeable.
- Assuming exactly-once delivery end-to-end.
- A consumer that performs non-idempotent work on redelivery.
- Infinite retries of permanent failures.
- Acknowledging before the side effect is durable.
- Publishing to a broker inside a database transaction and assuming atomicity.
- Using a queue for a synchronous request/response operation without a product reason.
- Using Kafka as a generic task queue without understanding retention, partitions, and consumer groups.
- A dead-letter queue that nobody monitors or can replay.
- Retry storms that amplify an outage.

Correct alternative: state the delivery model and failure semantics explicitly. Prefer the simplest transport that satisfies the workload and operational needs.

### 6.11 API and contract quality

Audit for:
- clear resource and operation semantics;
- request and response validation;
- stable error codes and useful error messages;
- bounded pagination and allowlisted sorting/filtering;
- authorization at the server boundary;
- explicit idempotency for retryable state-changing requests;
- backward-compatible contract evolution;
- generated or derived API documentation where practical.

Red flags:
- Controllers containing business workflows.
- DTOs that merely duplicate Zod schemas.
- Generic success envelopes that erase meaningful distinctions.
- `200 OK` returned for failures.
- API responses exposing ORM entities wholesale.
- Unbounded filter expressions or sort fields.
- Frontend-only authorization.
- Catch-all errors that return `null`, `{}`, or an empty array.

Correct alternative: make the API contract explicit, validated, minimal, and stable.

### 6.12 Security and tenancy

Use `../03-security-performance-and-lifecycle/10-security-auth-authorization.md` and `../01-architecture-and-domain-modeling/31-multi-tenancy-and-tenant-isolation.md`.

Audit:
- authentication vs authorization separation;
- permission, ownership, relationship, and tenant checks;
- least privilege;
- object-level access control;
- tenant context derivation from trusted identity;
- query scoping and RLS where used;
- secrets and PII handling;
- safe logging;
- rate limiting and abuse controls;
- CSRF/CORS/session/cookie configuration where relevant.

Critical red flags:
- Trusting a client-supplied tenant ID without checking membership.
- Checking only role but not resource ownership.
- Hiding a button and assuming the endpoint is protected.
- Reusing a tenant-scoped query without tenant context.
- Cross-tenant cache key collisions.
- Logging tokens, secrets, full payment details, or sensitive personal data.
- Authorization implemented only in UI code.
- A "SuperAdmin" bypass that accidentally skips tenant isolation in multi-tenant mode.

Correct alternative: enforce authorization at the server and data boundaries, and test both allow and deny paths, including wrong-tenant access.

### 6.13 Testing quality

Use `11-testing-vitest.md` and the project profile.

Tests must prove behavior, not merely execute lines.

Audit:
- whether assertions test outcomes and invariants;
- whether tests would fail if the implementation were wrong;
- failure paths, boundaries, and authorization denial;
- concurrency and duplicate delivery;
- integration tests against real infrastructure where mocks would hide important behavior;
- deterministic time, IDs, network, and state;
- isolation between tests;
- meaningful fixtures and builders;
- contract compatibility;
- test naming and diagnostic quality.

Red flags:
- Tests that assert only that a mock was called.
- Snapshot tests used as a substitute for behavior assertions.
- Mocking the database so heavily that constraints and transactions are never exercised.
- Testing private implementation details.
- Tests that duplicate the implementation algorithm.
- Tests with no meaningful assertions.
- `.skip`, `.only`, swallowed errors, or weakened assertions left behind.
- Coverage percentage treated as proof of quality.
- A test suite that passes only in a particular execution order.

Correct alternative: test observable behavior at the narrowest useful boundary. Use mocks for isolation, not to pretend infrastructure behavior has been tested.

### 6.14 Error handling and observability

Audit:
- errors classified by retryability and caller action;
- expected business outcomes not represented as generic exceptions;
- errors preserve useful cause/context;
- logs are structured and actionable;
- secrets and PII are redacted;
- traces/correlation IDs cross async boundaries;
- metrics represent service health and business outcomes;
- health checks distinguish liveness from readiness.

Red flags:
- `catch {}`.
- Logging and rethrowing the same error at every layer.
- Returning fake defaults after unexpected exceptions.
- Logging a stack trace without a request/job/correlation identifier.
- Swallowing errors in fire-and-forget promises.
- Alerting on every harmless business rejection.
- Metrics with unbounded labels such as user ID or raw URL.

Correct alternative: handle an error at the layer that can make a meaningful decision; otherwise preserve it with context and let the owning boundary translate it.

### 6.15 Performance and resource ownership

Audit:
- query count and payload size;
- CPU-heavy work on request threads;
- memory growth and unbounded collections;
- connection pool usage;
- caching correctness and invalidation;
- bundle size and client/server boundaries;
- repeated rendering or expensive derivation;
- concurrency and queue backpressure.

Red flags:
- Premature caching without an invalidation model.
- Redis introduced to avoid a query that has not been measured.
- Unbounded Promise.all over user-controlled input.
- Creating one database connection per request.
- Loading entire tables to filter in application memory.
- Memoization used to hide poor data flow.
- Large client components created for a tiny interaction.
- Performance claims with no measurement.

Correct alternative: measure representative workloads, fix the dominant bottleneck, and document the expected trade-off.

### 6.16 Dead code and configuration sprawl

Red flags:
- unused exports and dependencies;
- abandoned feature flags;
- duplicate configuration sources;
- environment variables that are never read;
- options that are never varied;
- generic registries with one entry;
- fallback code for impossible states;
- TODOs without owner or trigger;
- commented-out implementations;
- stale compatibility branches.

Correct alternative: remove code that has no current purpose, or document a real compatibility requirement with a removal condition.

### 6.17 Naming, comments, and readability

Code should communicate intent without requiring a prose translation.

Red flags:
- names such as `data`, `result`, `manager`, `processor`, `helper`, `common`, `base`, `utils` where the domain meaning is known;
- abbreviations that are not established vocabulary;
- comments that restate each line;
- comments that describe what the code used to do;
- TODOs used to hide incomplete work;
- one-letter identifiers outside narrow, conventional scopes;
- clever chaining or compressed expressions that obscure control flow.

Correct alternative:
- name domain concepts precisely;
- explain why a non-obvious decision exists;
- document invariants and constraints;
- keep control flow straightforward;
- delete stale comments instead of preserving historical noise.

### 6.18 Framework and library misuse

Audit whether the code uses the framework as intended:
- NestJS dependency injection and lifecycle boundaries;
- Next.js server/client boundaries, caching and routing semantics;
- Expo/native runtime constraints;
- React state ownership and effects;
- ORM transaction and query semantics;
- queue/broker delivery semantics;
- Zod parse/inference semantics.

Red flags:
- reimplementing a framework feature without a reason;
- relying on undocumented behavior;
- importing Node-only APIs into a native bundle;
- using React effects to synchronize state that should be derived;
- using a client component for server-owned data without need;
- framework decorators that conceal domain policy;
- global mutable singletons with request-specific data.

Correct alternative: use the framework's stable primitives at the framework boundary, and keep product rules framework-independent where practical.

## 7. AI-specific slop patterns

These patterns deserve explicit scrutiny because generative models frequently produce them.

| Pattern | Why it is slop | Correct alternative |
|---|---|---|
| Rewriting a working module instead of making a narrow change | Increases regression surface without proving value | Trace the defect and patch the owning seam |
| Creating `BaseService`, `BaseRepository`, `BaseController` pre-emptively | Encodes speculative reuse and spreads inheritance | Start concrete; extract only a stable shared contract |
| Adding interfaces for every class | Creates ceremony without substitutability | Add ports at real boundaries or where multiple implementations are required |
| Adding factories for one implementation | Hides a direct constructor call | Construct the implementation at the composition root |
| Adding generic CRUD frameworks | Erases domain-specific invariants and query needs | Keep use cases explicit; share only proven mechanics |
| Creating `utils/`, `helpers/`, `common/` dumping grounds | Removes ownership and discoverability | Place code beside the domain or capability that owns it |
| Excessive comments and docstrings | Adds noise while leaving code unclear | Improve names and structure; comment non-obvious why |
| Huge try/catch blocks | Blurs error ownership and often swallows failures | Catch at the boundary that can recover or translate |
| Repeated defensive null checks after validated contracts | Hides unclear ownership and makes impossible states look normal | Validate once at the trust boundary; model internal state accurately |
| Optional everything | Makes required data look optional and spreads fallback logic | Model required vs optional fields honestly |
| Over-generic hooks and components | Makes simple consumers configure many irrelevant options | Build a small component for the actual repeated behavior |
| Configuration objects with one fixed value | Pretends a variation point exists | Use a direct constant or implementation |
| Dependency injection for pure functions | Adds runtime wiring without a boundary | Use direct imports for pure deterministic logic |
| Abstraction layers that only rename calls | Increases navigation cost | Call the underlying API directly or add actual policy |
| Massive "cleanup" diffs | Makes review and regression diagnosis difficult | Separate mechanical formatting from behavior changes |
| Tests that mirror implementation | Prove the code does what it currently does, not that it is correct | Assert domain outcomes and invariants |
| Generated TODOs and placeholder handlers | Creates an illusion of completeness | Implement, explicitly defer with approval, or remove |
| Silent fallback to empty data | Turns failure into misleading success | Surface typed error or explicit empty state only when valid |
| Copying a neighbor's questionable code | Propagates old defects | Follow canonical rules and verify the behavior |
| "Enterprise-ready" scaffolding with no operational plan | Adds complexity without capability | Add only mechanisms with ownership, monitoring, and failure handling |

## 8. Architecture proportionality test

Before accepting an architectural pattern, answer:

1. What concrete problem exists today?
2. Which invariant or boundary does this pattern protect?
3. What simpler design was considered?
4. What new concepts must a maintainer learn?
5. What operational burden is added?
6. What evidence says the trade-off is worthwhile?
7. How will we know the pattern is no longer useful?

Reject the pattern if its main justification is fashion, anticipated scale without evidence, "best practice" without context, or making the code look more enterprise-grade.

## 9. Refactoring protocol

When asked to refactor or remove slop:

1. Record the current observable behavior and contracts.
2. Identify the smallest scope that owns the complexity.
3. Capture or add tests before changing behavior.
4. List candidate simplifications with their expected impact.
5. Separate mechanical cleanup from semantic changes.
6. Make one coherent change at a time.
7. Re-run focused tests after each meaningful step.
8. Review the final diff for unrelated churn.
9. Compare public behavior and contracts before/after.
10. Run all applicable repository gates after the last edit.

Do not:
- rename the whole codebase for stylistic consistency;
- reformat files unrelated to the task;
- replace one abstraction with a larger abstraction;
- collapse readable functions into dense expressions;
- delete compatibility behavior without checking consumers;
- "simplify" by removing validation, authorization, logging, or tests.

## 10. Audit workflow

### Pass 1 — Scope and evidence
- State audit mode and scope.
- Identify changed files and affected paths.
- Inspect source, configuration, tests, and contracts.
- Record any unverified assumptions.

### Pass 2 — Correctness and invariants
- Trace happy path and failure paths.
- Check data integrity, concurrency, authorization, and idempotency.
- Check boundary validation and error translation.

### Pass 3 — Design and maintainability
- Evaluate cohesion, coupling, abstraction, duplication, naming, and navigation cost.
- Check framework and domain boundaries.
- Identify dead code and configuration sprawl.

### Pass 4 — Tests and operations
- Evaluate whether tests prove outcomes.
- Inspect observability, retry behavior, resource limits, and rollout safety.
- Identify missing operational ownership.

### Pass 5 — Findings and disposition
- Assign severity and scope.
- Recommend the smallest correct alternative.
- Separate blockers from follow-up debt.
- Do not modify code unless the user requested remediation.

## 11. Stop conditions

Stop and ask for clarification or escalate when:
- the intended business behavior is ambiguous;
- a change could delete or irreversibly transform data;
- tenant isolation or authorization is uncertain;
- a payment or financial side effect may be duplicated;
- a public contract would break consumers;
- the correct consistency model is unknown;
- an architecture decision conflicts with an approved ADR;
- the requested shortcut would violate a security or data invariant.

Do not make a risky guess and disguise it as implementation progress.

## 12. Audit report template

```markdown
# Anti-Slop Code Audit

## Scope
- Mode:
- Repository / subsystem:
- Files and paths inspected:
- Files or runtime paths not inspected:
- Project profile / ADRs consulted:

## Executive assessment
- Overall: clean | acceptable with debt | needs remediation | unsafe to ship
- Critical findings:
- High findings:
- Medium findings:
- Low findings:

## Findings
### [CODE-001] [SEVERITY] Short title
- Location:
- Evidence:
- Why this is a problem:
- Concrete failure mode / cost:
- Expected invariant:
- Smallest correct alternative:
- Verification:
- Scope: introduced | directly relevant existing | unrelated legacy

## Good decisions worth preserving
- Cite specific design choices and why they work. Do not add generic praise.

## Recommended remediation order
1. Blockers
2. High-value simplifications
3. Medium debt
4. Optional improvements

## Verification
- Commands actually run:
- Tests actually run:
- Runtime paths inspected:
- Not verified:

## Boundaries
- What this audit did not inspect:
- Assumptions requiring confirmation:
```

## 13. Exit criteria

A code audit is complete only when:
- the scope is explicit;
- material findings have evidence;
- critical/high risks are identified;
- subjective preferences are not presented as defects;
- each finding includes a viable alternative;
- introduced findings are distinguished from legacy debt;
- verification claims are truthful;
- the report does not imply broader coverage than performed.

## 14. Red Flags & Anti-Patterns

The following are immediate reasons to challenge an implementation:

- "It compiles" used as the primary correctness argument.
- "We may need it later" used to justify an abstraction.
- A class, interface, factory, provider, hook, or wrapper with no distinct responsibility.
- A test suite that asserts calls but not outcomes.
- A retry policy without idempotency.
- A transaction that includes a network call.
- A tenant ID accepted from an untrusted client without membership verification.
- A schema duplicated manually in multiple layers.
- A component that owns fetching, business policy, formatting, and rendering when those concerns have separate owners.
- A generic utility whose name is broader than its actual behavior.
- A new framework or library introduced to solve a small local problem.
- A large rewrite with no measurable improvement.
- A catch-all error handler that hides the original failure.
- A "temporary" workaround without an owner, risk, and removal condition.
- A green test suite achieved by skipping tests, weakening assertions, or suppressing diagnostics.

For every red flag, state **what is wrong, why it matters, and the smallest correct alternative**. Do not merely paste this list into a review; connect the finding to actual code and behavior.

## Red Flags & Anti-Patterns

The following failures are especially relevant to this document's subject: **anti slop code audit**. Apply these checks alongside the detailed rules above.

| What not to do | Why it is wrong | Correct alternative |
|---|---|---|
| Bypass the documented contract or boundary | The rule exists to protect a concrete correctness, security, maintainability, or operational property; bypassing it reintroduces that failure mode. | Follow the documented contract. If it does not fit, identify the conflict, document evidence, and propose a narrowly scoped change to the rule. |
| Copy an example without checking the current project context | Examples can be version-specific or depend on assumptions that do not hold in this repository. | Inspect the project profile, current implementation, dependency versions, and relevant tests before adapting an example. |
| Silence a warning or failure without fixing its cause | Suppression hides evidence and makes future regressions harder to diagnose. | Fix the root cause; if suppression is unavoidable, keep it narrow, explain it, and obtain the required review. |
| Add abstraction, configuration, or tooling without a demonstrated need | Unnecessary machinery increases cognitive load and creates additional failure modes. | Prefer the smallest design that satisfies current requirements; introduce reusable machinery only when a real repeated need is demonstrated. |
| Verify only the happy path | Boundary, failure, permission, lifecycle, and recovery defects remain undetected. | Test the relevant success, invalid, denied, empty, partial, failure, retry, and recovery cases for the change. |
| Claim compliance without evidence | A written rule or agent assertion does not prove the implementation follows it. | Provide concrete code inspection, test output, runtime evidence, or review findings appropriate to the claim. |
