# 45 — Design Patterns, OOP, SOLID & Function Documentation Guide

> **Purpose:** Give engineers and AI agents a practical decision guide for object-oriented design, the SOLID principles, and ten named design patterns: Singleton, Factory, Builder, Decorator, Adapter, Proxy, Facade, Observer, Strategy, and Command.
>
> **Core rule:** Patterns are vocabulary for solving recurring design problems. They are not implementation targets, badges of sophistication, or a checklist. Start with the simplest design that clearly expresses the requirement. Introduce a pattern only when its trade-offs solve a real problem in this repository.

This document complements `21-oop-and-solid-principles.md`; it does not replace the technology-specific rules, DDD/CQRS rules, or approved ADRs. Read `../00-governance-and-agent-control/00-non-negotiables.md`, `01-repository-architecture.md`, `21-oop-and-solid-principles.md`, `22-architecture-terms.md`, `29-domain-driven-design.md`, and `30-cqrs.md` as applicable.

---

## 1. Mandatory agent instructions

Before introducing a class, interface, abstraction, inheritance hierarchy, or named design pattern, the agent MUST:

1. State the concrete problem being solved.
2. Identify the simplest viable alternative (plain function, object literal, conditional, constructor, or direct dependency).
3. Explain why that simpler alternative is insufficient now, not merely why a pattern might be useful someday.
4. Name the pattern only if the implementation genuinely matches its intent.
5. Describe the runtime and operational consequences: object lifetime, mutability, concurrency, failure behavior, memory retention, cleanup, and testability where relevant.
6. Identify the applicable SOLID principles and explain how the design follows them without forcing all five principles into every change.
7. Add tests for the behavior and the important failure/edge cases.
8. Document meaningful trade-offs and alternatives in the PR/task report; create or update an ADR when the decision is architectural, costly to reverse, security-sensitive, or affects multiple modules.

**Do not implement a pattern solely because the task or this guide mentions it.** If no genuine problem calls for it, explicitly say that no pattern is warranted and use the simpler design.

### Required design decision note

For each non-trivial abstraction or pattern introduced, include a short decision note in the implementation report or nearby architecture documentation:

- **Problem:** What concrete pressure or variation exists?
- **Chosen design:** What was introduced?
- **Why this design:** Which responsibility, dependency, lifecycle, or variation does it isolate?
- **Alternatives rejected:** What simpler options were considered, and why were they inadequate?
- **Costs:** What indirection, allocation, configuration, runtime behavior, or maintenance burden does it add?
- **Verification:** Which tests demonstrate its contract?

Do not create a separate ADR for every small class. Keep local decisions local; reserve ADRs for decisions with meaningful architectural consequences.

---

## 2. Function documentation requirement — mandatory

**Every function must have a clear documentation comment immediately above its declaration explaining what the function does, its intended behavior and contract, and why the chosen approach is appropriate; document important inputs, outputs, side effects, failure behavior and non-obvious trade-offs so a future maintainer can understand both what the function does and why it was designed that way.**

This requirement applies to:

- Exported and non-exported functions.
- Public, protected and private class methods.
- Constructors when their setup or invariants are not self-evident.
- Arrow functions assigned to variables or class fields.
- Callback functions that contain meaningful logic.
- React hooks and event handlers containing non-trivial behavior.
- Test helpers and custom test utilities when their behavior is not trivial.
- Lifecycle methods, message handlers, queue processors, scheduled jobs and event subscribers.

A function's documentation comment MUST be directly above the function, method, or variable declaration that owns the function. Do not place the only explanation several paragraphs away or in an unrelated README.

### 2.1 What good documentation looks like

Use JSDoc-style comments so editors and documentation tooling can surface the explanation. Follow the project's explicit return-type and access-modifier rules.

```ts
/**
 * Calculates the final order amount after applying the selected pricing policy.
 *
 * The function is pure: it does not mutate the order or read ambient configuration.
 * Keeping the pricing policy explicit makes the calculation deterministic and
 * allows each pricing strategy to be tested independently.
 *
 * @param order - Immutable order facts used by the calculation.
 * @param pricingPolicy - The policy selected for this order and customer context.
 * @returns The final amount in the currency's smallest supported unit.
 */
export function calculateFinalOrderAmount(
  order: Order,
  pricingPolicy: PricingPolicy,
): MoneyAmount {
  return pricingPolicy.calculate(order);
}
```

For a function with meaningful side effects, document those effects and cleanup/ownership expectations:

```ts
/**
 * Registers the order-created handler with the application's event bus.
 *
 * Registration is performed during module initialization so the handler is
 * installed once per application lifecycle, rather than once per request.
 * The returned disposer must be called by the owning module during shutdown
 * to prevent duplicate delivery and retained listener references.
 *
 * @param eventBus - The application-scoped event bus that owns the subscription.
 * @returns A disposer that unregisters this exact handler.
 */
export function registerOrderCreatedHandler(
  eventBus: ApplicationEventBus,
): () => void {
  const handler = (event: OrderCreatedEvent): void => {
    // Handler implementation.
  };

  eventBus.on('order.created', handler);

  return (): void => {
    eventBus.off('order.created', handler);
  };
}
```

The snippets are illustrative contracts; adapt names and types to the actual repository. Do not introduce forbidden TypeScript constructs to copy an example.

### 2.2 Documentation quality rules

**DO:**

- Explain the function's purpose in domain language.
- Explain why the function exists at this boundary rather than placing the behavior elsewhere.
- Document invariants, preconditions, postconditions and important assumptions.
- Document side effects: database writes, network calls, emitted events, cache mutation, logging, file access, state changes and resource ownership.
- Explain retry, idempotency, ordering, concurrency and transaction behavior when relevant.
- Explain error behavior: which expected failures can occur and how callers should handle them.
- Explain units, timezone assumptions, currency units, pagination semantics and inclusive/exclusive boundaries where relevant.
- Explain cleanup obligations and returned disposer/abort handles.
- Keep comments synchronized with implementation changes.
- Link to an ADR or canonical rule when the rationale is architectural and already documented there.

**DON'T:**

- Write comments that merely translate each line into English.
- Claim behavior that the code does not guarantee.
- Write vague comments such as `Handles user`, `Processes data`, or `Does the operation`.
- Copy the same generic paragraph above every method in a class.
- Invent complexity or a rationale after implementation to justify an unnecessary abstraction.
- Leave stale comments after changing behavior.
- Put secrets, personal data, credentials or sensitive operational details in comments.
- Use documentation as a substitute for types, validation, tests or clear naming.

### 2.3 Trivial functions and generated code

The default is documentation above every function. A genuinely trivial one-line function may use a concise one-sentence comment, but the comment must still explain its purpose when that purpose is not obvious from the name and type. Do not use a blanket “trivial functions are exempt” loophole.

Do not manually add comments to generated code, vendored code or files whose source is generated. Document the generator/template or the handwritten wrapper instead. Do not modify generated output merely to satisfy this rule.

### 2.4 Documentation is part of review

A function with missing, misleading or unhelpful documentation is incomplete under this rulebook. Reviewers must check the comment against the actual implementation, not merely check that a `/** */` block exists. Automated tooling may verify presence and formatting, but human review is required to judge whether the explanation is accurate and useful.

---

## 3. OOP foundations — use deliberately

Object-oriented programming is a way to model state, behavior, ownership and contracts. It is not a requirement to turn every module, data structure or function into a class.

### 3.1 Encapsulation

Hide mutable state and implementation details behind a small public API. Expose operations that preserve invariants rather than exposing fields that callers can mutate arbitrarily.

**Use when:** an object owns state, enforces invariants, manages a lifecycle, or coordinates behavior that must remain consistent.

**Avoid:** public mutable fields, setters that allow invalid states, and classes whose only purpose is to group unrelated static functions.

### 3.2 Abstraction

An abstraction should hide a real implementation detail behind a stable, meaningful contract.

**Use when:** multiple real implementations exist, a volatile external dependency needs isolation, or the boundary materially improves testing or architecture.

**Avoid:** interfaces with one implementation and no credible variation, `I`-prefixed interfaces created mechanically for every class, and generic abstractions that erase domain meaning.

### 3.3 Inheritance

Use inheritance only for a genuine substitutable “is-a” relationship with stable shared behavior and a contract every subtype can honor.

Prefer composition for “has-a”, “uses-a” and “delegates-to” relationships. Avoid deep inheritance, fragile base classes, and base classes that accumulate feature-specific conditionals.

### 3.4 Polymorphism

Use polymorphism when behavior varies behind a stable contract. In TypeScript, this can be achieved through interfaces, discriminated unions, function values or composition; a class hierarchy is not required.

Use discriminated unions for finite data/state variants. Use behavior interfaces or strategies when interchangeable behavior is genuinely selected or injected.

### 3.5 Composition

Build behavior by composing small collaborators with explicit ownership. Composition is usually easier to test and change than inheritance, but excessive object graphs can become harder to understand than a direct function.

### 3.6 Immutability and value objects

Prefer immutable inputs and return values when practical. Use value objects for domain concepts whose equality and validity depend on their value (for example `Money`, `EmailAddress` or `DateRange`). Do not create wrappers for primitive values without a domain invariant, type-safety benefit or meaningful behavior.

### 3.7 Dependency injection

Inject dependencies at clear composition roots. Depend on the narrowest useful contract. Do not instantiate infrastructure clients deep inside domain/application logic. Do not turn dependency injection into a service locator or a maze of providers.

---

## 4. SOLID — practical interpretation

SOLID is a set of design heuristics, not five mandatory refactorings for every function. Apply the principle that addresses the actual design pressure.

### 4.1 Single Responsibility Principle (SRP)

A module/class/function should have one cohesive responsibility and one primary reason to change.

**DO:** separate HTTP transport, application orchestration, domain policy and persistence when those concerns change independently.

**DON'T:** create one `UserService` that validates requests, sends emails, writes SQL, publishes Kafka events, formats UI data and manages authorization.

**Also DON'T:** split every three-line operation into its own class. Cohesion matters more than the number of files.

**Review question:** Can the responsibility be described clearly in one sentence? Are unrelated stakeholders or change reasons forcing edits to the same unit?

### 4.2 Open/Closed Principle (OCP)

A stable part of the system should be extendable without repeatedly modifying fragile central logic.

**DO:** use a strategy registry, handler map, plugin boundary or discriminated-union dispatch when new variants are expected and the extension point is real.

**DON'T:** introduce extension frameworks for a closed, tiny set of cases. A clear `switch` can be better than an abstract plugin system.

**Review question:** Is variation expected, and does the proposed extension point reduce the cost and risk of adding a real variant?

### 4.3 Liskov Substitution Principle (LSP)

Every implementation of a contract must preserve its promises: accepted inputs, output meaning, error semantics, side effects and relevant timing/consistency guarantees.

**DO:** test all implementations against the same contract tests.

**DON'T:** let one repository silently truncate data while another rejects it; let one storage provider return public URLs when the contract promises private signed URLs; or let a subtype strengthen preconditions unexpectedly.

**Review question:** Can callers swap implementations without learning provider-specific surprises?

### 4.4 Interface Segregation Principle (ISP)

Consumers should depend only on the operations they need.

**DO:** define narrow reader/writer or capability-specific contracts when consumers genuinely need different subsets.

**DON'T:** split an interface into dozens of one-method interfaces without distinct consumers or meaningful boundaries.

**Review question:** Does an implementation or consumer have to depend on methods it does not use?

### 4.5 Dependency Inversion Principle (DIP)

High-level policy should not depend directly on low-level infrastructure details. Both should depend on an intentional boundary where appropriate.

**DO:** let application use cases depend on a repository or gateway contract, with infrastructure implementing it at the edge.

**DON'T:** make the domain import Prisma, Redis, NestJS decorators, React, Kafka clients or vendor SDKs.

**Review question:** Can infrastructure change without rewriting the domain policy? Is the abstraction worth its indirection?

---

## 5. Pattern selection at a glance

| Pattern | Use it when | Avoid it when | Typical example |
|---|---|---|---|
| Singleton | Exactly one application-scoped instance is required and its lifecycle is controlled by the composition root/container | You want convenient global access, mutable global state, or one instance per serverless process is being mistaken for one instance globally | NestJS DI-managed connection/client provider |
| Factory | Construction or implementation selection has meaningful rules/variation | It only wraps `new` without adding a decision or invariant | Select an object-storage adapter from validated configuration |
| Builder | Constructing a valid object requires many optional/ordered steps or complex validation | A simple constructor/object literal is clear | Build a complex report/export request with validated options |
| Decorator | Add cross-cutting behavior around an unchanged contract through composition | One conditional or a framework interceptor already solves it | Metrics/retry/caching wrapper around a gateway, with policy safeguards |
| Adapter | Translate an incompatible external API/model into the application's own contract | The external API already matches the required contract | Stripe SDK adapter implementing `PaymentGateway` |
| Proxy | Control access to a subject while preserving its interface | You only want to rename/wrap a call or add unrelated behavior | Lazy-loading, access-control or remote proxy with explicit latency/error semantics |
| Facade | Provide a simpler cohesive entry point over a complex subsystem | You are hiding important business decisions or creating a god service | A use-case facade coordinating a complex export subsystem |
| Observer | Multiple interested consumers react to a state/event change without the publisher knowing them | A direct function call is enough, or event ordering/durability is being assumed without guarantees | Domain event dispatch or UI subscription with cleanup |
| Strategy | Several interchangeable algorithms/policies are selected by context | There is only one behavior or a short, stable conditional is clearer | Pricing, shipping, tax or retry policy |
| Command | Represent an action/request as data or an object with explicit execution semantics | A direct function call is simpler and no queueing/history/retry/authorization boundary is needed | CQRS command or queued job request |

Pattern names are not interchangeable. In particular:

- **Adapter** translates an interface; **Decorator** preserves an interface while adding behavior; **Proxy** controls access to a subject; **Facade** simplifies access to a subsystem.
- **Factory** decides how an object is created; **Builder** assembles a complex object step by step.
- **Strategy** represents a replaceable algorithm; **Command** represents a request/action, often with identity, metadata or lifecycle.
- **Observer** is a notification relationship; it does not automatically provide durable messaging, retries, ordering, exactly-once delivery or transactional consistency.

---

## 6. Singleton

### Intent

Ensure a single instance within a clearly defined lifecycle/scope and provide a controlled way for the application to access it.

### Use it when

- A resource is intentionally application-scoped (for example, a connection-pool manager or metrics registry) and the DI container/composition root owns its lifecycle.
- The framework already provides a singleton provider scope and the resource is safe to share.
- Shared instance identity is a real requirement, not merely a convenience.

### Do not use it when

- You want a globally accessible mutable object.
- You are hiding dependencies behind `getInstance()` calls.
- Tests need to reset global state between cases.
- The application may run in multiple processes, containers, serverless instances, workers or regions and you incorrectly assume a process-local singleton is globally unique.
- A request-specific, tenant-specific or user-specific value is being stored in a singleton.
- A singleton retains request objects, tenant data, closures or unbounded caches.

### Preferred implementation in this stack

Prefer framework/container-managed scope (for example NestJS's default singleton provider scope) rather than hand-written static singleton machinery. Keep request-specific data out of singleton fields. Inject configuration and dependencies explicitly. Document initialization and shutdown ownership.

### Security and lifecycle cautions

A singleton is not a security boundary. Never use it as an authorization mechanism. Do not store the current user or tenant in mutable singleton state. Concurrent requests can interleave. Ensure connections/listeners/timers are closed by the owning lifecycle.

### Red flags

- `static instance` added to every service.
- `getInstance()` called throughout domain code.
- A singleton containing `currentUser`, `currentTenant` or request context.
- A singleton cache with no size/TTL/eviction policy.
- Tests that depend on execution order because singleton state leaks between tests.

---

## 7. Factory

### Intent

Centralize meaningful construction decisions and return an object that satisfies a stable contract.

### Use it when

- The concrete implementation depends on validated runtime configuration.
- Construction involves several coordinated dependencies or invariants.
- You need to select among providers, parsers, serializers or strategies.
- Construction should be kept at the composition boundary rather than scattered through business logic.

### Do not use it when

- `new SomeClass(input)` is already clear and safe.
- The factory merely renames a constructor.
- The factory contains business workflows that belong in an application service/domain policy.
- It becomes a giant switch for unrelated object families.

### Example shape

```ts
/**
 * Creates the configured object-storage adapter at the infrastructure boundary.
 *
 * Provider selection is centralized here so application services depend on
 * ObjectStorage rather than vendor SDKs or environment-variable details.
 * The configuration must already have passed runtime validation.
 *
 * @param configuration - Validated provider-specific storage configuration.
 * @returns The adapter that implements the application's storage contract.
 */
export function createObjectStorage(
  configuration: ObjectStorageConfiguration,
): ObjectStorage {
  switch (configuration.provider) {
    case 's3':
      return new S3ObjectStorage(configuration);
    case 'firebase':
      return new FirebaseObjectStorage(configuration);
  }
}
```

The discriminated union must be exhaustive according to the repository's approved TypeScript conventions. Do not add casts or weaken types to force the example to compile.

### Red flags

- A factory per entity with no construction complexity.
- Factories that return unrelated types behind a vague `object`/`any` contract.
- Provider selection based on unvalidated environment strings.
- Business rules hidden inside a factory.

---

## 8. Builder

### Intent

Construct a complex object in explicit steps while preserving validity and making optional configuration readable.

### Use it when

- There are many optional configuration choices and positional parameters would be unreadable.
- Construction has meaningful ordered steps.
- The object must not be observable until required invariants are satisfied.
- A fluent API materially improves readability for a complex request/configuration.

### Do not use it when

- An object literal or constructor with a small number of required arguments is sufficient.
- The builder allows invalid intermediate state to escape.
- The builder is used for every DTO/entity by habit.
- Fluent chaining hides side effects or makes debugging difficult.

### Requirements

- Keep the builder scoped to a real complex construction problem.
- Validate required fields before `build()` returns.
- Make defaults explicit and deterministic.
- Avoid mutable static builder state.
- Do not reuse a mutable builder across requests unless its reset and concurrency semantics are proven.
- Prefer immutable output.
- Document whether `build()` can be called more than once and whether it mutates/resets the builder.

### Red flags

- `UserBuilder` for `{ id, name }`.
- Builder methods that perform network/database writes.
- A builder that can produce partially valid production objects.
- A builder whose method order is undocumented and fragile.

---

## 9. Decorator

### Intent

Wrap an object that implements a contract and add behavior while preserving that contract. Decorators can be stacked.

### Use it when

- You need reusable cross-cutting behavior such as metrics, tracing, caching, retry policy or audit instrumentation around a port.
- The wrapped implementation should remain unaware of the added concern.
- The decorator can preserve the contract's semantics.

### Do not use it when

- A framework interceptor/middleware/pipeline already provides the right mechanism.
- The added behavior changes the contract unexpectedly.
- Stacking makes execution order impossible to reason about.
- Caching or retrying a non-idempotent operation would be unsafe.

### Requirements

- Implement the same interface/contract as the wrapped object.
- Preserve errors, cancellation, ordering and result semantics unless the contract explicitly says otherwise.
- Make decorator order explicit and test it.
- For caching, define key scope, tenant isolation, TTL, invalidation and maximum size.
- For retries, define retryable errors, attempts, jitter, timeout, idempotency and total deadline.
- For metrics/logging, avoid secrets and sensitive payloads.

### Distinguish language/framework decorators

TypeScript decorator syntax (`@Injectable`, `@Controller`, etc.) is a language/framework metadata mechanism. The GoF Decorator pattern is object composition that wraps an object and preserves its interface. They are related in name/history but are not automatically the same implementation technique. Do not claim a class uses GoF Decorator merely because it has an `@Decorator` annotation.

### Red flags

- A cache decorator that leaks data across tenants.
- A retry decorator that duplicates payment or other non-idempotent effects.
- Decorator stacks with undocumented order.
- A wrapper that swallows errors or changes return semantics silently.

---

## 10. Adapter

### Intent

Translate one interface or data model into the interface expected by the application.

### Use it when

- Integrating a third-party SDK, external API, legacy module or provider with incompatible naming, types, errors or semantics.
- Protecting the domain/application layer from vendor-specific models.
- Supporting more than one provider behind one stable application contract.

### Do not use it when

- The external dependency already matches the application's needs.
- The adapter merely forwards every method without translation or boundary value.
- You are using it to conceal incompatible semantics that cannot safely be reconciled.

### Requirements

- Keep vendor imports inside the infrastructure adapter.
- Translate external errors into stable application-level errors without losing useful diagnostic context.
- Normalize units, timestamps, pagination, nullability and status semantics explicitly.
- Validate untrusted external responses at runtime.
- Do not leak vendor SDK types through domain/application contracts.
- Contract-test each adapter against the shared port contract.

### Example shape

`StripePaymentGateway` implements the application's `PaymentGateway`; it maps application commands into Stripe SDK requests and maps Stripe responses/errors back into application result/error types.

### Red flags

- Domain entities importing provider SDK types.
- Adapter returning raw provider responses to every caller.
- Silent lossy conversion, truncation or defaulting.
- Different adapters violating the same port's contract.

---

## 11. Proxy

### Intent

Provide a substitute object with the same interface that controls or mediates access to the real subject.

### Use it when

- Access must be authorized or guarded at the object boundary.
- Expensive resources should be loaded lazily.
- A remote object needs a local interface with explicit remote-call semantics.
- Access needs instrumentation or lifecycle mediation and a decorator is not the more accurate concept.

### Do not use it when

- It adds hidden network calls to an interface callers assume is local/cheap.
- It hides authorization that should be enforced at the actual server/data boundary.
- It creates surprising lazy side effects.
- A simple explicit service method is clearer.

### Requirements

- Preserve the subject's contract and document additional latency/failure behavior.
- Make authorization checks server-side and non-bypassable; a client-side proxy is not security enforcement.
- Avoid leaking proxy internals or exposing raw subject references that bypass mediation.
- Define cache consistency and invalidation if caching is involved.
- Define timeout, cancellation and retry semantics for remote proxies.

### Red flags

- A proxy that gives the illusion of a local call while hiding unbounded remote latency.
- An authorization proxy that can be bypassed by directly reaching the underlying repository.
- Lazy initialization with race conditions or leaked resources.

---

## 12. Facade

### Intent

Offer a simpler, cohesive entry point over a subsystem whose internal collaboration is legitimately complex.

### Use it when

- A caller repeatedly has to coordinate several subsystem operations in the same valid sequence.
- The facade expresses a meaningful use case or subsystem capability.
- It reduces coupling without hiding important choices or failure states.

### Do not use it when

- It becomes a `GodService`, `UniversalManager` or catch-all service.
- It simply forwards every method from every subsystem.
- It hides transactions, partial failures, permissions or side effects.
- It duplicates application orchestration already owned by a use case.

### Requirements

- Give it a cohesive domain/application name.
- Keep it thin enough that its orchestration is understandable.
- Make transaction boundaries and partial-failure behavior explicit.
- Keep authorization at the correct application/domain/data boundaries.
- Avoid exposing internal subsystem objects.

### Red flags

- `ApplicationFacade` with dozens of unrelated methods.
- A facade that bypasses domain invariants.
- A facade used as a dumping ground because the correct module boundary is unclear.

---

## 13. Observer

### Intent

Allow interested subscribers to react to a published event or state change without the publisher directly depending on every subscriber.

### Use it when

- Multiple independent consumers legitimately react to the same event.
- UI components need to subscribe to external state.
- In-process domain/application events are appropriate and their lifecycle is controlled.
- The existing messaging/event infrastructure provides the needed delivery semantics.

### Do not use it when

- A direct function call is simpler and there is one known consumer.
- You need durable delivery but are using an in-memory event emitter.
- You assume event ordering, exactly-once processing or transactionality without guarantees.
- Subscription cleanup is unclear.

### Requirements

- Prefer existing event infrastructure; do not build a parallel pub/sub system.
- Distinguish in-process notifications from durable Kafka/RabbitMQ messages.
- Document delivery, ordering, retry, duplicate and failure semantics.
- Retain and invoke unsubscribe/disposer handles.
- Avoid unbounded listener registration.
- Avoid publishing mutable object references that subscribers can alter unexpectedly.
- Ensure subscriber failures do not accidentally prevent required subscribers from running unless fail-fast behavior is intentional.
- Use an outbox or other approved consistency mechanism when a database transaction must reliably publish an event.

### React/Expo lifecycle

Subscriptions created by a component/effect must be removed when the component unmounts or dependencies change. Use the exact callback reference for unsubscription. Follow `../03-security-performance-and-lifecycle/43-memory-leaks-lifecycle-and-garbage-collection.md`.

### Red flags

- Event listener added on every request/render without removal.
- In-memory events used for cross-process durability.
- A subscriber performing critical work with no retry/dead-letter/observability strategy.
- Event payloads containing secrets or unnecessary personal data.

---

## 14. Strategy

### Intent

Encapsulate interchangeable algorithms or policies behind a common contract so the appropriate behavior can be selected without spreading conditional logic through callers.

### Use it when

- There are multiple real algorithms or business policies.
- The selected behavior varies by tenant, customer, product, region or runtime configuration.
- Each strategy can be tested independently.
- New strategies are a credible extension point.

### Do not use it when

- Only one strategy exists and no real variation is expected.
- A small exhaustive conditional is clearer.
- Strategy classes merely wrap one-line expressions with no independent behavior.
- The selection map is mutable or can be influenced by untrusted input.

### Requirements

- Define a narrow behavior contract.
- Make strategy selection explicit and validated.
- Ensure all strategies honor the same semantics (LSP).
- Keep policy separate from infrastructure execution.
- Use immutable registries or controlled DI configuration where appropriate.
- Test each strategy and the selection logic.

### Red flags

- Strategy selected from raw query/body input without authorization/validation.
- Different strategies return subtly incompatible units or error semantics.
- A strategy registry becomes a service locator for unrelated services.

---

## 15. Command

### Intent

Represent a request to perform an action as a distinct message/object, separating the request from the component that executes it.

### Use it when

- An application use case has a clear command contract.
- The action needs validation, authorization, idempotency, audit metadata, queueing, retry, scheduling or tracing.
- CQRS separates write intent from query/read models.
- An operation must be serialized, persisted or dispatched to a handler.

### Do not use it when

- A direct function call is clearer and no command lifecycle is needed.
- Every trivial method is wrapped in a class just to claim CQRS.
- Commands are treated as events (a command asks for an action; an event states that something happened).
- The command object contains infrastructure clients or executable behavior when it should be a validated data contract.

### Requirements

- Name commands as imperative intent (`CreateOrder`, `CancelSubscription`).
- Validate at the trust boundary and enforce authorization in the handler/use case.
- Make idempotency explicit for retried or externally triggered operations.
- Define transaction and outbox behavior for side effects.
- Keep command payloads minimal; do not include secrets or irrelevant personal data.
- Ensure queue consumers are safe under at-least-once delivery.
- Separate command handling from query handling where CQRS is justified.

### Red flags

- A command class for every trivial helper function.
- A command accepted from a client and executed without server authorization.
- A command handler that mixes transport parsing, domain policy and persistence without clear boundaries.
- Treating “command queued” as “business operation completed”.

---

## 16. Pattern distinctions — avoid confusing the ten

| If the problem is… | Consider… | Key question |
|---|---|---|
| Which concrete implementation should be constructed? | Factory | Is construction/selection genuinely variable or complex? |
| How do I assemble a complex valid object? | Builder | Are staged options/validation materially clearer than an object literal? |
| How do I translate an external interface? | Adapter | What mismatch is being translated? |
| How do I add behavior while preserving the same contract? | Decorator | Can the wrapper preserve semantics and be safely composed? |
| How do I control access to an object? | Proxy | Is mediation a real requirement, and are hidden costs explicit? |
| How do I simplify a complex subsystem? | Facade | Is there one cohesive use-case entry point? |
| How do multiple consumers react to a change? | Observer | What are delivery, ordering and cleanup guarantees? |
| How do I swap algorithms/policies? | Strategy | Are there multiple meaningful interchangeable behaviors? |
| How do I represent an action/request? | Command | Does the action need identity, validation, dispatch or lifecycle? |
| How do I ensure one managed instance per lifecycle? | Singleton / DI scope | Who owns the instance, state and shutdown? |

Do not force a pattern when two patterns appear related. Select the one that accurately describes the primary problem. A solution may combine patterns, but each layer must have a distinct reason to exist.

---

## 17. Applying patterns to this technology stack

### NestJS

- Prefer NestJS dependency injection and provider scopes over custom singleton registries.
- Use factories/providers for meaningful infrastructure selection and construction.
- Use adapters around Prisma, payment, email, storage and broker SDKs where they protect application contracts.
- Use interceptors/guards/pipes/filters for framework-level cross-cutting concerns where appropriate; do not recreate them with arbitrary decorators.
- Use commands/handlers when CQRS is justified by the use case, not because the framework supports it.
- Use application/domain events for appropriate decoupling, and Kafka/RabbitMQ/outbox patterns for durable cross-process delivery as required.

### Next.js

- Do not use process-level singleton state for user-, tenant- or request-specific data.
- Be careful with module-scope caches in server rendering and serverless environments; define tenant/user cache keys, bounds and invalidation.
- Use adapters for external services and server-only boundaries.
- Keep UI components simple; do not introduce GoF patterns to decorate ordinary JSX unnecessarily.
- Prefer direct composition, hooks and small functions unless a real strategy/command/subscription boundary exists.

### Expo / React Native

- Use dependency composition at application boundaries; avoid global mutable singleton state for screen/session-specific values.
- Clean up observer subscriptions, event listeners, timers and native resources when screens/components unmount or lose ownership.
- Use adapters around native modules when they isolate platform-specific behavior behind a stable contract.
- Avoid builders/factories for ordinary component props and data objects.
- Do not assume JavaScript garbage collection releases native handles, camera sessions, subscriptions or OS resources; follow `../03-security-performance-and-lifecycle/43-memory-leaks-lifecycle-and-garbage-collection.md`.

### PostgreSQL, Redis and messaging

- A repository/adapter may isolate database and cache clients, but do not hide transaction boundaries or consistency semantics.
- A singleton connection pool is a process-scoped resource, not a globally unique database connection; configure pool limits and graceful shutdown.
- Observer-style in-process events are not a replacement for durable messaging.
- Command handlers and queue consumers must be idempotent where retries/duplicate delivery are possible.
- Strategy selection for tenant-specific policy must not become a way to bypass authorization or RLS.

---

## 18. OOP and pattern testing requirements

Test the contract and behavior, not the existence of a pattern name.

- **Singleton/DI scope:** verify one instance within the intended container scope; verify no request/tenant state leaks; verify shutdown cleanup.
- **Factory:** verify every supported configuration maps to the correct implementation; invalid configuration fails clearly; no unvalidated fallback.
- **Builder:** verify required fields, defaults, invalid combinations, immutability and repeated-build behavior.
- **Decorator:** verify wrapped behavior, added behavior, error propagation, ordering, cancellation and idempotency implications.
- **Adapter:** run shared contract tests against every adapter; verify external error and data mapping.
- **Proxy:** verify access rules, lazy initialization, failure/timeout behavior and that no bypass path exists.
- **Facade:** verify orchestration order, transaction boundaries, partial failures and authorization.
- **Observer:** verify subscription, notification, unsubscribe, duplicate handling and subscriber failure behavior.
- **Strategy:** verify each strategy against the common contract and verify safe selection.
- **Command:** verify validation, authorization, idempotency, handler behavior, retries and side effects.

Do not mock the behavior under test. Use integration tests for framework DI, database transactions, queue/broker delivery and native lifecycle behavior where unit tests cannot establish the real guarantee.

---

## 19. Anti-patterns and Red Flags

| Red flag | Why it is wrong | Correct alternative |
|---|---|---|
| Pattern-first implementation | Adds indirection without a demonstrated problem | Start with the simplest design; introduce a pattern only when pressure exists |
| Singleton for convenience | Hides dependencies and mutable global state | Use explicit DI and controlled lifecycle ownership |
| Singleton stores request/tenant context | Concurrent requests can leak data across users/tenants | Pass context explicitly or use correctly scoped request context |
| Factory wraps a trivial constructor | Adds ceremony and another file to navigate | Use a constructor/object literal |
| Builder for a small object | Makes simple construction verbose | Use a typed object literal or constructor |
| Decorator changes semantics silently | Callers cannot rely on the original contract | Preserve contract; document intentional behavior changes |
| Adapter leaks vendor types | Couples core code to a provider | Translate to application-owned contracts |
| Proxy hides remote work | Callers underestimate latency and failure modes | Make remote boundaries explicit in naming/contracts |
| Facade becomes a god service | Centralizes unrelated responsibilities | Split by cohesive use case/subsystem boundary |
| Observer without cleanup | Retains listeners and can duplicate work | Own subscriptions and dispose them explicitly |
| In-memory observer for durable work | Process crash loses notifications | Use durable messaging/outbox where required |
| Strategy for one behavior | Adds unnecessary abstraction | Keep the direct implementation until variation exists |
| Command wrapper for every function | Turns simple code into ceremony | Use direct function calls unless command lifecycle is needed |
| SOLID applied mechanically | Produces interface/class sprawl | Apply only the principle that solves a real design pressure |
| Inheritance for code reuse | Couples subclasses to base implementation details | Prefer composition or a focused shared function |
| Interface for every class | Adds indirection without a stable boundary | Define interfaces at actual dependency/variation boundaries |
| Comments repeat implementation | Creates noise and stale documentation | Explain purpose, contract, side effects and rationale |
| No function documentation | Future maintainers cannot recover intent or trade-offs | Add the required documentation comment immediately above every function |
| Comments claim guarantees not tested | Documentation becomes misleading | Align comments, types, implementation and tests |

---

## 20. Mandatory design review checklist

Before approving a non-trivial OOP/pattern change, answer:

- [ ] What concrete problem is being solved?
- [ ] Could a function, object literal, direct constructor or small conditional solve it more simply?
- [ ] Is the selected pattern's intent accurately matched?
- [ ] Is the abstraction boundary owned by the correct layer?
- [ ] Is the public contract small and meaningful?
- [ ] Are dependencies explicit and injected at the correct boundary?
- [ ] Is mutable state minimized and properly scoped?
- [ ] Are object/resource lifetimes and cleanup explicit?
- [ ] Are concurrency and multi-tenant implications understood?
- [ ] Are failure, retry, idempotency and transaction semantics explicit where relevant?
- [ ] Are all implementations substitutable under the same contract?
- [ ] Are tests verifying behavior and failure paths rather than class structure?
- [ ] Does every function have a useful documentation comment immediately above it?
- [ ] Does the documentation explain why the approach was chosen without merely restating code?
- [ ] Have security, performance, memory and maintainability trade-offs been reviewed?
- [ ] Is an ADR needed because this is a cross-module or costly-to-reverse decision?

If the answer to “what problem does this pattern solve?” is vague, do not introduce the pattern.

---

## 21. Definition of Done

A change involving OOP, SOLID or design patterns is complete only when:

1. The implementation uses the simplest design that satisfies the actual requirement.
2. Any named pattern is correctly applied and its trade-offs are documented.
3. SOLID principles relevant to the change are explained in the implementation report/review.
4. Every function has a useful documentation comment directly above it, including purpose, contract and rationale.
5. Lifecycle, cleanup, concurrency, tenant isolation and resource usage are addressed where relevant.
6. Unit/contract/integration tests verify behavior and important negative paths.
7. No speculative abstraction, unnecessary inheritance, global mutable state or pattern ceremony remains.
8. Applicable rules in `../00-governance-and-agent-control/00-non-negotiables.md`, `21-oop-and-solid-principles.md`, `../04-quality-testing-and-verification/34-anti-slop-code-audit.md`, `../04-quality-testing-and-verification/39-testing-coverage-and-quality.md`, `../03-security-performance-and-lifecycle/41-security-hardening.md`, `../03-security-performance-and-lifecycle/42-resource-efficiency-and-memory-footprint.md`, and `../03-security-performance-and-lifecycle/43-memory-leaks-lifecycle-and-garbage-collection.md` are satisfied.

---

## 22. How to explain the design in the final report

For every substantial class/interface/pattern added or materially changed, include a concise table:

| Element | Responsibility | Pattern/principle | Why this approach | Alternatives considered | Tests |
|---|---|---|---|---|---|
| Actual symbol | Actual responsibility | Actual pattern/SOLID principle | Concrete reason | Simpler alternatives and why rejected | Test references |

Do not list a pattern if the code does not genuinely implement it. Do not claim “all SOLID principles followed” without explaining which principles mattered and what design decision demonstrates them.

**The goal is not to maximize patterns, classes, interfaces or comments. The goal is to make intent, contracts, ownership and trade-offs obvious to the next engineer who has to maintain this code.**

## Red Flags & Anti-Patterns

The following failures are especially relevant to this document's subject: **design patterns oop solid practical guide**. Apply these checks alongside the detailed rules above.

| What not to do | Why it is wrong | Correct alternative |
|---|---|---|
| Bypass the documented contract or boundary | The rule exists to protect a concrete correctness, security, maintainability, or operational property; bypassing it reintroduces that failure mode. | Follow the documented contract. If it does not fit, identify the conflict, document evidence, and propose a narrowly scoped change to the rule. |
| Copy an example without checking the current project context | Examples can be version-specific or depend on assumptions that do not hold in this repository. | Inspect the project profile, current implementation, dependency versions, and relevant tests before adapting an example. |
| Silence a warning or failure without fixing its cause | Suppression hides evidence and makes future regressions harder to diagnose. | Fix the root cause; if suppression is unavoidable, keep it narrow, explain it, and obtain the required review. |
| Add abstraction, configuration, or tooling without a demonstrated need | Unnecessary machinery increases cognitive load and creates additional failure modes. | Prefer the smallest design that satisfies current requirements; introduce reusable machinery only when a real repeated need is demonstrated. |
| Verify only the happy path | Boundary, failure, permission, lifecycle, and recovery defects remain undetected. | Test the relevant success, invalid, denied, empty, partial, failure, retry, and recovery cases for the change. |
| Claim compliance without evidence | A written rule or agent assertion does not prove the implementation follows it. | Provide concrete code inspection, test output, runtime evidence, or review findings appropriate to the claim. |
