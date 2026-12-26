# 39 — Testing Strategy, Coverage & Verification Standard

## 0. Purpose

This document defines how to build a trustworthy test suite for TypeScript systems using Jest or Vitest, including NestJS, Next.js, PostgreSQL, Redis, BullMQ, RabbitMQ, Kafka, and Expo / React Native.

The goal is not to maximize the number of tests or make a coverage badge green. The goal is to make regressions difficult to introduce and easy to diagnose.

**Coverage is a diagnostic signal, not proof of correctness.** A line can execute while its result is never checked. A branch can execute without asserting the correct outcome. A test can pass while testing only a mock's behavior.

The required standard is:
- high measured coverage;
- meaningful behavioral assertions;
- explicit edge-case coverage;
- realistic integration tests at important boundaries;
- deterministic, isolated, maintainable tests;
- mutation testing or equivalent assertion-quality checks for critical logic;
- a repeatable local and CI verification process.

This file supplements `11-testing-vitest.md`. If an older blanket statement conflicts with this strategy, use this document's behavior-first approach: important behavior and meaningful branches must be tested; trivial implementation details do not need a test merely because a function exists.

## 1. Coverage targets

### 1.1 Repository-wide minimum

For each supported coverage metric, the required coverage is **100%**:

| Metric | Required gate |
|---|---:|
| Statements | 100% |
| Branches | 100% |
| Functions | 100% |
| Lines | 100% |

All four metrics must independently meet the threshold. A 99% line score does not compensate for 82% branch coverage.

100% is required, and it is not a quota to game: every covered line and branch needs a meaningful assertion. Only generated code may be excluded, and each other exclusion needs explicit human approval.

### 1.2 Critical code

For security-sensitive, financial, authorization, tenancy, concurrency, and data-integrity code, line coverage is not enough: cover every branch of the decision logic with scenario tests. Examples include:
- authentication and refresh-token state transitions;
- authorization decisions and permission boundaries;
- tenant resolution and tenant-scoped repository access;
- money, tax, discount, inventory, and balance calculations;
- payment, refund, and order state transitions;
- idempotency and deduplication;
- retry, backoff, dead-letter, and message acknowledgement logic;
- transaction/outbox state transitions;
- validation of untrusted external input.

100% is not a substitute for scenario design. For these areas, include invariant tests, integration tests, and concurrency tests where applicable.

### 1.3 Thresholds must fail CI

Configure the actual test runner to fail when any metric falls below the minimum. A markdown promise is not enforcement.

Use per-file thresholds or protected critical-path thresholds where supported. A large, well-tested utility must not hide an uncovered authorization service. Avoid arbitrary per-file thresholds for generated glue or framework entry points; instead classify files transparently and protect business-critical files individually.

Coverage must be collected from the intended source files, not from compiled output, generated clients, test helpers, or duplicate build artifacts.

### 1.4 Do not chase a perfect number dishonestly

Never:
- add tests that only import or execute code to inflate coverage;
- assert `toBeDefined()` when a meaningful result is available;
- mock the function under test;
- mock every dependency so the test verifies only wiring;
- mark files or branches ignored solely to raise the percentage;
- exclude difficult code because it is difficult to test;
- add meaningless `default` branches just to satisfy coverage;
- split or rearrange code solely to manipulate the report;
- weaken assertions or remove failing tests to restore a threshold;
- use `test.skip`, `it.skip`, `describe.skip`, `.only`, or equivalent in committed code;
- claim coverage without showing the command, scope, and report.

If a line is genuinely unreachable, explain why and prefer removing dead code. If a branch is impossible by construction, encode that invariant in types or validation rather than hiding the uncovered branch.

## 2. First understand the testing vocabulary

- **Statement coverage:** Did the test suite execute each executable statement?
- **Line coverage:** Did the suite execute each relevant source line?
- **Function coverage:** Was each function invoked?
- **Branch coverage:** Were both outcomes of decisions exercised, such as `if/else`, ternaries, `switch` cases, optional fallbacks, and boolean short-circuit paths?
- **Unit test:** Tests a small unit in isolation, usually a pure function or domain object.
- **Integration test:** Tests multiple real components together across a meaningful boundary, such as service + database or producer + broker.
- **End-to-end test:** Exercises a user-visible or externally observable workflow through the application boundary.
- **Contract test:** Verifies that two sides agree on a request, response, event, or message shape and semantics.
- **Regression test:** Captures a previously broken behavior so the same defect cannot return.
- **Mutation testing:** Deliberately changes production code (for example, `>` to `>=`) to check whether tests detect the defect.

A healthy test strategy uses all appropriate levels. It does not try to make every scenario an end-to-end test.

## 3. Test behavior, not implementation

Tests should describe what a caller, user, database, broker, or external system can observe.

Prefer:
- returned values;
- persisted state;
- emitted domain events;
- published messages;
- HTTP status and response contract;
- authorization allow/deny outcomes;
- visible UI changes;
- navigation and accessibility behavior;
- retry, acknowledgement, and idempotency outcomes.

Avoid tests coupled to:
- private methods;
- internal call order without a behavioral reason;
- exact helper decomposition;
- incidental implementation details;
- the number of times a pure helper is called;
- React component state internals;
- framework metadata when the runtime behavior can be tested.

A test should fail when the promised behavior breaks and continue passing when the implementation is safely refactored.

### Red Flags & Anti-Patterns

| Red flag | Why it is wrong | Correct alternative |
|---|---|---|
| `expect(result).toBeDefined()` for a rich result | Proves almost nothing | Assert exact meaningful fields and invariants |
| Assert a mock was called, but not the outcome | The system can be broken while the mock call still occurs | Assert externally observable result and side effect |
| Test private methods directly | Locks tests to implementation | Test through the public contract |
| Snapshot every component by default | Large snapshots are noisy and easy to approve blindly | Assert meaningful accessible output and interactions |
| One happy-path test per feature | Leaves invalid, boundary, and failure behavior unprotected | Build a scenario matrix |
| Mock database, repository, service, and provider together | No real integration behavior remains | Mock only external boundaries in unit tests; add integration tests with real infrastructure |
| Tests pass only in a particular order | Shared state or cleanup is broken | Isolate state and run tests independently |
| Sleep-based timing assertions | Flaky and slow | Use fake clocks, controlled promises, or observable synchronization |
| Catch an error and assert only that something threw | Wrong errors can pass | Assert error type/code and unchanged state |
| Coverage exclusions grow without review | The report stops representing the codebase | Require a documented reason, owner, and review date |

## 4. Build a test plan before implementation

For each feature or bug fix, identify:

1. The contract or behavior being protected.
2. The main success path.
3. Every meaningful decision/branch.
4. Invalid input and validation boundaries.
5. Empty, missing, null, duplicate, and maximum/minimum cases where relevant.
6. Failure behavior and recovery.
7. Authorization and tenant boundaries.
8. Concurrency or ordering hazards.
9. Persistence and side-effect guarantees.
10. UI states and accessibility expectations, if user-facing.

Use a scenario matrix. Example for creating an order:

| Scenario | Expected behavior | Test level |
|---|---|---|
| Valid request | Order is created with correct totals | Integration |
| Missing required field | Validation error; no write | Unit + API |
| Quantity is zero/negative | Rejected | Unit + API |
| Quantity exceeds stock | Conflict; stock unchanged | Integration |
| User lacks permission | Forbidden; no write | API integration |
| User belongs to another tenant | No cross-tenant read/write | Security integration |
| Duplicate idempotency key | Same logical result; no duplicate order | Integration |
| Database failure | Transaction rolls back | Integration |
| Concurrent purchase of final unit | Stock never becomes negative | Concurrency integration |

Do not blindly copy the sample scenarios. Derive them from the actual domain invariants.

## 5. Edge-case catalogue

Consider the relevant categories for every change. Do not add irrelevant tests merely to tick boxes.

### 5.1 Inputs and validation
- empty string, whitespace-only string;
- missing property vs explicit `null`;
- zero, negative, fractional, maximum, and overflow values;
- malformed identifiers and wrong casing;
- Unicode, emoji, combining characters, and long text;
- duplicate array entries;
- empty arrays and unexpectedly large arrays;
- unknown enum values;
- invalid dates, leap days, timezone offsets, daylight-saving boundaries;
- numeric precision, currency minor units, rounding boundaries;
- unexpected fields and malformed external payloads.

### 5.2 Collections and pagination
- zero records;
- one record;
- exact page boundary;
- one record beyond page boundary;
- last page;
- empty page beyond end;
- duplicate sort values with deterministic tie-breaker;
- invalid cursor;
- deleted records between pages;
- concurrent inserts or updates where consistency matters.

### 5.3 State transitions
- every valid transition;
- every forbidden transition;
- repeated transition;
- stale version / optimistic concurrency conflict;
- missing prior state;
- already completed/cancelled/expired state;
- recovery after partial failure.

### 5.4 Errors and external boundaries
- timeout;
- connection refused;
- authentication failure;
- rate limit;
- malformed response;
- partial response;
- provider returns a duplicate;
- provider succeeds but local persistence fails;
- local persistence succeeds but acknowledgement fails;
- retry exhaustion;
- cancellation and shutdown.

### 5.5 Security
- unauthenticated;
- authenticated but unauthorized;
- wrong role;
- missing permission;
- wrong tenant;
- forged tenant identifier;
- resource ownership mismatch;
- revoked/expired token;
- replayed request;
- mass-assignment attempt;
- injection-shaped input;
- secrets absent from logs and responses.

## 6. Unit testing standards

Unit-test pure domain logic, calculations, policies, mappers with meaningful transformations, validators, and state machines.

A good unit test:
- has a descriptive name stating behavior;
- arranges only the necessary inputs;
- invokes the public function or method;
- asserts a meaningful result or invariant;
- is deterministic and independent;
- does not duplicate the implementation in the assertion;
- covers boundaries and meaningful branches.

Do not create a test file for every trivial getter or one-line pass-through merely to satisfy a literal rule. Test behavior with risk, branching, transformation, domain meaning, or a public contract.

Prefer table-driven tests when cases share the same behavior shape. Keep each case named so failures are diagnosable.

## 7. Integration testing standards

Integration tests are mandatory for important interactions that unit mocks cannot prove.

### PostgreSQL
Use a real isolated test database or a disposable database container for:
- migrations and schema constraints;
- unique and foreign-key constraints;
- transactions and rollback;
- isolation and concurrent writes;
- row-level security and tenant scoping;
- pagination and ordering;
- query behavior and locking;
- outbox writes in the same transaction as domain state.

Do not substitute an in-memory database when PostgreSQL-specific behavior matters.

Each test must use isolated data, deterministic cleanup, and a known schema state. Never run destructive test setup against a developer's or production database.

### Redis
Use a real disposable Redis instance for behavior involving:
- atomic operations;
- locks and leases;
- TTL and expiration;
- Lua scripts;
- distributed rate limits;
- BullMQ internals;
- cache invalidation and race conditions.

### BullMQ
Verify:
- job payload validation;
- retry count and backoff behavior;
- duplicate job/idempotency behavior;
- stalled-job recovery where configured;
- delayed jobs and scheduling;
- concurrency limits;
- graceful shutdown;
- failure and dead-letter handling;
- worker side effects are idempotent.

Do not rely exclusively on mocking `Queue.add()` and asserting it was called.

### RabbitMQ
Verify:
- durable exchange/queue/binding configuration where required;
- routing keys and bindings;
- manual acknowledgement;
- nack/requeue behavior;
- dead-letter routing;
- redelivery and duplicate handling;
- publisher confirms where required;
- consumer shutdown and reconnect behavior.

### Kafka
Verify:
- key/partition assumptions;
- serialization and schema compatibility;
- consumer group behavior;
- offset commit timing;
- at-least-once duplicate processing;
- retry topics / dead-letter topics;
- ordering guarantees within a partition;
- rebalance and shutdown behavior.

Do not claim exactly-once business effects merely because a broker offers exactly-once features. Prove the end-to-end business invariant.

### NestJS
Use Nest testing utilities for module wiring and HTTP integration. Test pipes, guards, interceptors, filters, serialization, dependency configuration, and request context at the boundary where their behavior matters.

### Next.js
Test server-side data access and route behavior at their appropriate boundary. For user interactions, test rendered behavior rather than implementation details. Add browser-level tests for high-value workflows.

### Expo / React Native
Use the repository's supported Jest + `jest-expo` setup when configured. Test rendered screens and user interactions with React Native Testing Library. Mock native capabilities at the platform boundary, not the screen's own business logic. Add device/simulator smoke tests for flows that depend on permissions, secure storage, deep links, keyboard behavior, native modules, or platform-specific lifecycle.

## 8. End-to-end tests

E2E tests should cover a small set of high-value user journeys, not every UI variation.

Examples:
- sign in, refresh session, sign out;
- create/edit/delete a core resource;
- role-based access denial;
- tenant isolation;
- complete checkout/payment test-mode flow;
- inventory reservation and order confirmation;
- mobile deep link and authenticated navigation.

E2E tests must use isolated test accounts and test infrastructure. Never call real payment, messaging, email, or production services unless the environment is explicitly a safe sandbox.

Use stable selectors based on roles, labels, and accessible names. Avoid brittle CSS selectors and arbitrary sleeps.

## 9. Property-based and invariant testing

For logic with a large input space, consider property-based testing (for example, `fast-check`) rather than hand-writing hundreds of near-identical examples.

Useful properties:
- normalization is idempotent;
- encode/decode round-trips;
- sorting is stable and deterministic;
- money totals never become negative unless explicitly allowed;
- inventory never drops below zero;
- a permission denial never produces a write;
- applying the same idempotent command twice has one logical effect;
- state transitions preserve aggregate invariants.

A property must express a real invariant, not a tautology that repeats the implementation.

## 10. Mutation testing

Use mutation testing for critical business logic and high-risk modules when the project can support it (for TypeScript, evaluate Stryker Mutator and its supported runner integration).

A surviving mutant means the suite did not detect a deliberate behavioral change. Review whether:
- the test is missing;
- the assertion is too weak;
- the mutated behavior is equivalent;
- the mutation is outside the intended test scope.

Do not set an arbitrary global mutation score before measuring runtime and noise. Start with critical modules, establish a baseline, then set an enforceable target. Mutation testing complements coverage; it does not replace it.

## 11. Jest and Vitest configuration

Use the runner already established by the project profile. Do not migrate runners as an incidental part of a feature.

For Vitest, use the coverage provider supported by the installed version (V8 or Istanbul). For Jest, use its configured coverage provider. Do not mix runner-specific configuration examples without checking the installed version.

Illustrative Vitest configuration (adapt paths and package versions to the repository):

```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    coverage: {
      enabled: true,
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      exclude: [
        "**/*.d.ts",
        "**/*.generated.ts",
        "**/generated/**",
        "**/__tests__/**",
        "**/*.config.ts",
      ],
      reporter: ["text", "html", "lcov"],
      thresholds: {
        statements: 100,
        branches: 100,
        functions: 100,
        lines: 100,
      },
    },
  },
});
```

The example is not a copy-paste guarantee. Confirm the installed Vitest major version, workspace configuration, include/exclude semantics, and whether the chosen provider supports the required behavior. Keep exclusions minimal and documented.

Illustrative Jest configuration:

```ts
export default {
  collectCoverage: true,
  collectCoverageFrom: [
    "src/**/*.{ts,tsx}",
    "!src/**/*.d.ts",
    "!src/**/*.generated.ts",
    "!src/**/generated/**",
    "!src/**/__tests__/**",
  ],
  coverageReporters: ["text", "html", "lcov"],
  coverageThreshold: {
    global: {
      statements: 100,
      branches: 100,
      functions: 100,
      lines: 100,
    },
  },
};
```

For Expo, keep the repository's `jest-expo` preset and native transform configuration. Add coverage configuration without replacing working Expo transforms. Validate with the actual installed Jest, jest-expo, React Native, and Expo versions.

### Workspace rules
- Each package must have a clear coverage owner and command.
- The root command must run the intended package test suites and fail if any package fails.
- Do not accidentally aggregate the same source twice.
- Do not let one package's coverage hide another package's low coverage.
- Publish per-package reports and a root summary.
- Make CI thresholds deterministic and consistent with local commands.

## 12. Test data, factories, and fixtures

Use explicit, typed test builders/factories for complex domain inputs. A factory should make relevant variation obvious.

Good:
- `buildOrder({ status: "pending", items: [...] })`
- `buildUser({ role: "manager", organizationId: tenantA })`

Avoid:
- giant fixtures containing dozens of unrelated defaults;
- factories that hide important values;
- mutable global fixtures shared across tests;
- random data without a fixed seed;
- production PII or copied production records;
- factories that bypass validation or domain invariants without making that explicit.

Prefer a small number of realistic fixtures plus targeted edge-case builders.

## 13. Mocking policy

Mock at true external boundaries:
- third-party HTTP APIs;
- email/SMS providers;
- payment gateways in unit tests;
- operating-system capabilities;
- time and randomness when necessary;
- broker/network boundary in unit tests.

Do not mock:
- the unit under test;
- internal domain logic to make a test pass;
- your own repository when the purpose is to test its SQL/ORM behavior;
- the database in tests intended to verify constraints or transactions;
- framework routing/navigation when the test is intended to verify real routing behavior.

Every mock must have a reason. Reset/restore mocks between tests. Prefer dependency injection and explicit fakes over global module mocking when it improves clarity.

## 14. Determinism, isolation, and runtime

Tests must:
- pass independently and in randomized order where supported;
- avoid shared mutable state;
- clean up timers, subscriptions, workers, servers, queues, and database rows;
- use fake timers for time-dependent unit logic;
- avoid arbitrary sleeps;
- use bounded timeouts with diagnostic failure messages;
- close application contexts and network clients;
- avoid tests that depend on developer machine state;
- use fixed seeds for generated data;
- avoid concurrency unless concurrency is the behavior being tested.

A flaky test is a defect in the test suite. Do not normalize rerunning until green.

## 15. Coverage review workflow

When coverage is below target:

1. Run the full relevant test suite with coverage.
2. Inspect the HTML/text report and identify uncovered files, lines, functions, and branches.
3. Prioritize business-critical and recently changed code.
4. Read the uncovered code and understand the intended behavior.
5. Decide whether the missing path is a real behavior, invalid state, dead code, or an instrumentation artifact.
6. Add a test that asserts the behavior/invariant.
7. Run the focused test.
8. Run the full package suite and coverage again.
9. Review the test itself for weak assertions and implementation coupling.
10. Check mutation testing for critical paths when practical.
11. Report remaining gaps honestly.

Do not write tests by staring at uncovered line numbers without understanding the behavior. Coverage reports identify where execution is missing; they do not tell you what the correct expected result should be.

## 16. Baseline adoption for an existing repository

Do not turn on a 100% global gate in a legacy repository with 40% coverage and then either block all work or exclude most of the code.

Use a ratchet migration:

1. Measure current coverage with a reproducible command.
2. Save the baseline report as a CI artifact.
3. Identify critical modules and protect them first.
4. Add 100% thresholds for newly changed files or a touched-file policy where tooling can enforce it reliably.
5. Add package-level thresholds in manageable increments.
6. Prevent coverage from decreasing below the baseline.
7. Raise thresholds in small, scheduled steps until every metric reaches 100%.
8. Keep the final global gate at 100%.
9. Track exclusions and remove them as code becomes testable.

Do not misrepresent a temporary baseline as meeting the final standard. Record the current percentage, target, owner, and next ratchet step in the project profile.

## 17. CI and completion requirements

A task that adds or changes behavior is incomplete until:
- relevant unit tests pass;
- relevant integration tests pass;
- critical E2E flows pass where the change affects them;
- coverage thresholds pass, or a documented pre-existing baseline limitation is reported without weakening the gate;
- no skipped/only tests were introduced;
- no assertion was weakened to obtain a green run;
- lint and typecheck pass;
- the relevant build passes;
- the actual command output and limitations are reported.

For a Turborepo, preserve the established root completion commands (for example `pnpm run lint` and `pnpm run test`): they must all exit 0. Do not invent these commands for the standalone Next.js or Expo boilerplates; define their actual commands in each project profile.

## 18. Required test report

```markdown
## Test & Coverage Report

### Commands
- Command:
- Exit code:
- Environment:

### Coverage
| Scope | Statements | Branches | Functions | Lines |
|---|---:|---:|---:|---:|
| Package / app | | | | |
| Critical module(s) | | | | |

### Scenarios added
- Success:
- Invalid input:
- Boundary / edge:
- Failure / recovery:
- Authorization / tenant:
- Concurrency / idempotency:
- UI / accessibility:

### Test levels
- Unit:
- Integration:
- Contract:
- E2E:
- Property-based:
- Mutation:

### Gaps and exclusions
- Uncovered meaningful behavior:
- Excluded files and reasons:
- Flaky or environment-dependent tests:
- Not verified:

### Assessment
- Thresholds met:
- Regressions detected:
- Remaining risks:
```

## 19. Red Flags & Anti-Patterns

- **Coverage-only tests:** code executes but no meaningful result is asserted. Replace with behavior assertions.
- **Happy-path-only suites:** valid requests work, invalid and failure paths are untested. Derive a scenario matrix from contracts and invariants.
- **Mock everything:** no real integration is verified. Keep unit tests isolated but add integration tests at database, broker, and framework boundaries.
- **Global exclusions:** entire directories disappear from coverage without evidence. Exclude only generated or non-owned files with documented reasons.
- **Untested catch blocks:** error handling is assumed correct. Assert error classification, state preservation, logging safety, and recovery.
- **No tenant-negative tests:** only same-tenant access is verified. Test cross-tenant reads and writes explicitly.
- **No duplicate-message tests:** consumers work once but fail on redelivery. Test idempotency and acknowledgement behavior.
- **Snapshot approval by habit:** snapshots are updated without reviewing semantic changes. Review diffs and prefer targeted assertions.
- **Arbitrary sleeps:** timing hides race conditions. Use synchronization primitives and fake time.
- **Coverage threshold lowered to pass CI:** the gate becomes meaningless. Fix missing tests or document a time-bounded baseline migration.
- **Tests coupled to private implementation:** harmless refactoring breaks tests. Assert public behavior.
- **Flaky tests tolerated:** intermittent failures undermine CI trust. Fix isolation, time, ordering, and cleanup.
- **Mutation score treated as a vanity metric:** equivalent mutants and runtime costs are ignored. Inspect survivors and apply mutation testing where it adds signal.

## 20. Definition of a trustworthy test suite

A suite is trustworthy when:
- all four coverage metrics meet the enforced target for the applicable scope;
- meaningful branches and critical edge cases are exercised;
- assertions detect incorrect behavior rather than merely execution;
- integration boundaries use realistic infrastructure where required;
- high-risk invariants have explicit tests;
- tests are deterministic and independently runnable;
- CI enforces the same quality gate as local development;
- exclusions and remaining gaps are transparent;
- the suite gives maintainers confidence to refactor, not fear of touching code.
