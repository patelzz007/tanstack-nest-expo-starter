# 18 — Definition of Done

A feature is done only when every applicable item below is satisfied. "It works when I click through it" is the start of this checklist, not the end of it.

## The completion gate (first, and non-negotiable)

Before anything else on this list can count, run the repository's documented lint, type-check, test, build, and applicable CI-equivalent commands from the repository root, **after your last edit**. Exact command names are defined in `rules/project-profile.md` and must be verified against the package manifests and CI workflows. Do not assume pnpm or a particular script name.

If a required gate fails, fix the cause and re-run it. Suppression comments, config relaxation, skipped tests, and weakened assertions are not fixes. Full rules and the reporting requirement are in `../00-governance-and-agent-control/00-non-negotiables.md`, `13-ci-cd-and-quality-gates.md`, `../00-governance-and-agent-control/32-ai-agent-execution-protocol.md`, and `39-testing-coverage-and-quality.md`. An agent that cannot run the commands reports NOT VERIFIED, never "done".

## Code

- [ ] Correct architectural layer
- [ ] Existing patterns reused
- [ ] Type-safe (no forbidden constructs — `../00-governance-and-agent-control/00-non-negotiables.md`)
- [ ] No magic numbers or unexplained constants
- [ ] No dead code
- [ ] Explicit public API
- [ ] No new circular dependency
- [ ] SOLID principles respected for any new class/interface design
- [ ] Any non-trivial class/interface/pattern choice is justified against a simpler alternative (`../01-architecture-and-domain-modeling/45-design-patterns-oop-solid-practical-guide.md`)
- [ ] Every function has an accurate documentation comment immediately above it explaining purpose, contract and why the approach was chosen; meaningful side effects, errors and lifecycle obligations are documented
- [ ] No pattern is introduced as ceremony; relevant SOLID principles and trade-offs are explained in the implementation report
- [ ] No unreviewed shortcut or hack — this is a starter kit, not a prototype (`../05-delivery-documentation-and-operations/15-feature-development-process.md`)

- [ ] Meaningful behavior has tests at the appropriate level
- [ ] Edge cases and failure paths were considered
- [ ] Statements, branches, functions, and lines coverage reported; thresholds met or legacy ratchet status disclosed (`39-testing-coverage-and-quality.md`)
- [ ] No skipped/only tests, weakened assertions, or unexplained coverage exclusions

## API

- [ ] Request validation (zod, shared with Swagger — `../02-platforms-and-technical-stack/05-contracts-zod-api.md`)
- [ ] Server-side validation is independent and complete — not assumed to be "already handled" by frontend validation
- [ ] Response contract
- [ ] Stable error codes
- [ ] Authentication
- [ ] Authorization explicitly mapped (permission, ownership, tenant, ReBAC, RLS — `../03-security-performance-and-lifecycle/10-security-auth-authorization.md`)
- [ ] Rate limits considered
- [ ] Pagination/filter/sort bounded and allowlisted
- [ ] No N+1 introduced; endpoint verified fast under a realistic dataset size
- [ ] Any concurrent-write path is race-condition safe
- [ ] Required audit events are produced for security-sensitive and business-critical state changes, according to the project's approved audit policy; do not log secrets or unnecessary personal data

## Database

- [ ] Prisma schema updated
- [ ] Migration created
- [ ] `seed.ts` updated to match
- [ ] Deletion/retention semantics follow the approved project policy (soft delete only where required; physical deletion or retention may be required for privacy, legal, or lifecycle reasons)
- [ ] Constraints reviewed
- [ ] Indexes reviewed against actual access patterns
- [ ] Tenant isolation reviewed
- [ ] Transaction boundary reviewed

## Async

- [ ] Correct transport chosen (HTTP/Kafka/RabbitMQ/BullMQ)
- [ ] Payload schema defined
- [ ] Idempotency handled — mandatory if payment-related
- [ ] Retry policy defined
- [ ] Dead-letter behavior defined
- [ ] Observability (correlation IDs) wired through
- [ ] No new single point of failure introduced

## Object storage (if applicable)

- [ ] Upload validation (type/size) enforced
- [ ] Large uploads use multipart upload with per-chunk retry
- [ ] Access URLs signed/scoped appropriately
- [ ] No storage credentials exposed to the client

## Web

- [ ] SSR/client boundary justified
- [ ] TanStack Query used appropriately, no duplicated server state in Zustand
- [ ] Client-side validation uses the same shared schema as the backend
- [ ] Loading/error/empty states
- [ ] Responsive
- [ ] Accessible
- [ ] Light/dark
- [ ] No low-level business logic

## Mobile

- [ ] Expo runtime safe (no Node/DOM-only imports)
- [ ] Secure storage reviewed for any sensitive data
- [ ] Accessibility reviewed
- [ ] Loading/error states
- [ ] Network failure considered

## SEO and public content (when applicable)

- [ ] Route is classified and indexability is intentional (`../06-product-design-and-discovery/44-seo-content-and-search-optimization.md`)
- [ ] Audience, page purpose and search intent are clear
- [ ] Content is original, relevant, useful and fact-checked; no fabricated evidence or experience
- [ ] Semantic heading structure and readable content are verified
- [ ] Title and meta description accurately represent the page and are unique where required
- [ ] Canonical, robots directives, sitemap inclusion and status codes are consistent
- [ ] Private, preview, account and transactional routes are not accidentally indexable or exposed
- [ ] Internal links, image alt text, social metadata and structured data (if eligible) are reviewed
- [ ] Primary content is present in the rendered page and responsive/accessibility checks pass
- [ ] SEO technical checks and editorial review are complete; no ranking guarantees are claimed

## Tests

- [ ] Tests for changed observable behavior, domain invariants, and meaningful failure paths; do not test private implementation details solely to achieve one-test-per-function coverage
- [ ] Integration tests where a boundary changed
- [ ] Contract tests where API/event changed
- [ ] Authorization denial test
- [ ] Tenant isolation test
- [ ] Async duplicate/retry behavior, idempotency for payment flows

## Operations

- [ ] Logs (structured, no sensitive data)
- [ ] Metrics
- [ ] Tracing/correlation
- [ ] Health/readiness unaffected or updated
- [ ] Failure behavior for every new external dependency

## Documentation

- [ ] README/package docs
- [ ] ADR if architecture changed
- [ ] Runbook if operations changed
- [ ] Endpoint permission mapping recorded

## Verification

- [ ] configured lint command — zero errors, run after the last edit
- [ ] typecheck
- [ ] configured test command — all green, run after the last edit
- [ ] typecheck
- [ ] build
- [ ] migration validation

## What "done" is not

```text
❌ "It works when I click through it myself" is not done — it hasn't
   been tested against the cases a real, adversarial, or simply unlucky
   user will hit.

❌ "The happy path has a test" is not done — the denial/error/edge cases
   are where the real risk lives (11-testing-vitest.md).

❌ "I'll add the audit logging/tests/docs in a follow-up PR" is not done
   — per ../05-delivery-documentation-and-operations/15-feature-development-process.md, this is exactly the kind of
   silent shortcut this project does not accept. If a follow-up is
   genuinely, deliberately agreed as the right sequencing (rare), it's
   an explicit, tracked ticket referenced in THIS PR, not an
   unaccountable good intention.

❌ "CI is green" alone is not done if the change needed a human judgment
   call this checklist calls for (an ADR, a runbook, a migration
   rollout plan) that no automated check can verify.
```

## Done means

Every applicable box above is checked, honestly — not glanced at and assumed. A PR description that walks through this checklist explicitly (or references it) gives a reviewer a real starting point instead of a blank diff to reverse-engineer intent from.

## Definition of Done vs Definition of Ready — where each applies

`../05-delivery-documentation-and-operations/15-feature-development-process.md` introduces Definition of Ready as the bookend BEFORE work starts; this document is the bookend AFTER. A feature that was never properly Ready often can't cleanly reach Done either — scope that was ambiguous at the start tends to surface as an incomplete or contested checklist at the end, when it's far more expensive to renegotiate. If you find yourself unable to check off items on this list because the requirement was never actually clear, that's a signal to trace the gap back to a missed Definition-of-Ready step, not to quietly lower this document's bar to match what got built.

## Worked example — applying the full checklist to one PR

Continuing the "download invoice PDF" example from `../05-delivery-documentation-and-operations/15-feature-development-process.md`:

```text
Code: ✅ correct layer, ✅ type-safe, ✅ no magic numbers (PDF page
  margins pulled from a named constant, not bare numbers), ✅ no dead code.

API: ✅ request validation (order ID is a validated UUID param),
  ✅ authorization explicitly mapped (ownership check: only the order's
  own customer or an admin), ✅ rate limiting added (PDF generation is
  CPU-expensive — capped at 10/minute per user).

Database: N/A — no schema change for this feature.

Async: the PDF is generated synchronously for now (small orders, proven
  fast enough in testing) — documented explicitly as a deliberate choice,
  with a noted follow-up trigger ("if p99 generation time exceeds 3s,
  revisit as a queued BullMQ job") rather than left as an unstated assumption.

Object storage: ✅ generated PDF uploaded with a short-lived (5 minute)
  signed download URL, ✅ not publicly readable.

Web: ✅ loading state while generating, ✅ error state if generation
  fails, ✅ responsive, ✅ accessible (download link has a clear
  accessible name, not just a bare icon).

Tests: ✅ unit test for the ownership-denial case, ✅ unit test for the
  happy path, ✅ integration test confirming the signed URL actually
  works against a test storage bucket.

Operations: ✅ generation duration logged as a metric, so the "revisit
  as async" trigger above is actually measurable, not just a comment.

Documentation: ✅ endpoint documented in the orders module README,
  ✅ permission mapping recorded per ../03-security-performance-and-lifecycle/10-security-auth-authorization.md.

Verification: ✅ lint, ✅ typecheck, ✅ tests, ✅ build all green in CI.
```

This is what "every applicable box, checked honestly" looks like for one small, real feature — not a rubber stamp, but a genuine walk through each relevant concern with a specific, verifiable answer for each one.

## Done checklist by artifact (quick view)

```text
Endpoint done      = contract + guards mapped + service/policy + repo (race-safe, tenant-scoped, soft-delete aware)
                     + audit covered + Swagger from zod + rate limit + tests (allowed/denied/tenant/unauth/edge) + docs
Table/column done  = schema + migration + seed.ts + indexes + soft-delete fields + contract updated + backfill plan if needed
Job/consumer done  = schema versioned + idempotent + retry classified + dead-letter path + metrics + correlation + tests (duplicate/retry)
UI component done  = props generic + CVA variants + ref + events + tokens + a11y + light/dark + responsive + states + tests + docs
Page/screen done   = smart owns data + URL state + loading/empty/error + validation shared with server + layout unchanged + verified on devices
Upload flow done   = multipart + per-chunk retry + resume + validation + signed short-lived URLs + scoped creds + scan + cleanup policy
Migration done     = safe on large tables + expand/contract if breaking + tested on production-shaped data + rollback/forward plan
Bugfix done        = failing test first + root cause fixed + same-class bugs searched + regression test kept
```

## Root-cause and reusable-design completion criteria

For a bug, regression, flaky test, performance issue, or operational defect:

- [ ] The original behavior is reproduced or supported by captured evidence.
- [ ] Expected and actual behavior are stated.
- [ ] The root cause and violated invariant are identified, or the unresolved uncertainty is explicitly reported.
- [ ] The correction is made at the owning layer; no symptom-masking workaround remains undisclosed.
- [ ] A regression test covers the original failure mode.
- [ ] Adjacent consumers and failure modes have been reviewed.
- [ ] Verification was run after the final edit.

For shared or extensible code:

- [ ] The intended consumers and actual reuse cases are identified.
- [ ] Shared code contains mechanisms/contracts, not one product's business policy.
- [ ] Every abstraction has a stable, minimal contract and demonstrable value.
- [ ] Variation points are explicit, and supported variants preserve security and data invariants.
- [ ] No speculative framework, plugin registry, generic factory, or base class was introduced.
- [ ] Compatibility and downstream consumers have been checked.


## Anti-slop completion gates

- [ ] Code has been reviewed against `34-anti-slop-code-audit.md`.
- [ ] Every introduced high/critical code-quality finding is fixed or explicitly escalated.
- [ ] If UI changed, the rendered interface has been reviewed against `../06-product-design-and-discovery/35-anti-slop-design-audit.md`.
- [ ] Visual review includes representative desktop and mobile widths, plus meaningful interaction states.
- [ ] Screenshots or equivalent evidence are available when the task materially changes visual output.
- [ ] The report distinguishes checks actually run from checks not run.

A task is not complete merely because generated code compiles, tests pass, or a screenshot looks attractive. Correct behavior, maintainable implementation, and coherent user experience are separate requirements.


## UI / design (when applicable)

- [ ] `../06-product-design-and-discovery/38-design-rules.md` read before UI changes
- [ ] Existing design tokens and components reused
- [ ] Sentence case; no prohibited decoration or typography
- [ ] No nested cards or decorative pills
- [ ] 390px/narrow viewport checked
- [ ] Dark mode checked
- [ ] Keyboard navigation and visible focus checked
- [ ] Loading, empty, error, disabled, and success states checked where relevant
- [ ] Actual rendered UI inspected; source-only review is not visual approval (`../06-product-design-and-discovery/35-anti-slop-design-audit.md`)


## Security, resource and lifecycle completion gates

### Security (when applicable)
- [ ] Relevant threat boundaries and abuse cases were considered using `../03-security-performance-and-lifecycle/41-security-hardening.md`.
- [ ] Authentication and exact object/action authorization are enforced server-side.
- [ ] Tenant scope is derived from trusted context and applied to every affected read/write/list/export/job path.
- [ ] Inputs are runtime-validated and bounded; privileged fields cannot be mass-assigned.
- [ ] Secrets and sensitive data do not leak into clients, URLs, logs, artifacts or errors.
- [ ] Rate, size, time, pagination and concurrency limits are appropriate to the operation.
- [ ] Security-relevant allowed and denied cases have tests.
- [ ] Any security exception has explicit human approval, scope, mitigation, owner and expiry.

### Resource efficiency (when applicable)
- [ ] Relevant resource budgets and bounds were considered using `../03-security-performance-and-lifecycle/42-resource-efficiency-and-memory-footprint.md`.
- [ ] Concurrency, queue prefetch, connection pools, cache cardinality, payload size and retry loops are bounded.
- [ ] Large data is paginated or streamed rather than accumulated without limit.
- [ ] Backpressure and overload behavior are defined for producer/consumer paths.
- [ ] Performance or memory claims are supported by a reproducible measurement or a clear bounded-resource argument.

### Lifecycle and leak prevention (when applicable)
- [ ] Every long-lived resource has an explicit owner, acquisition point and cleanup/disposal point.
- [ ] Cleanup covers success, failure, cancellation, timeout, unmount/blur and shutdown as applicable.
- [ ] Cleanup is safe to repeat and partial initialization failures release already-acquired resources.
- [ ] Timers, listeners, observers, subscriptions, streams, sockets, connections, workers and native handles are released.
- [ ] Tests or profiling verify cleanup/resource counts where practical; nondeterministic GC timing is not asserted.

### Mandatory AI guardrails
- [ ] No fake coverage or meaningless assertions were added.
- [ ] No configuration sprawl or duplicate tooling was introduced without evidence.
- [ ] No unrelated automatic refactoring was performed without a concrete reason.
- [ ] Visual verification is reported honestly; source tests are not represented as rendered UI inspection.
- [ ] No rule was silently bypassed through suppressions, skipped tests, exclusions, disabled gates or weakened thresholds.
- [ ] No fabricated verification, symptom-masking fix, speculative optimization, security-by-assumption or green-CI theatre remains.


## Product identity and interaction completion gates

For substantial UI work, completion requires evidence that the implementation follows the approved product art direction in `../06-product-design-and-discovery/46-visual-art-direction-and-product-identity.md`; a clean generic template is not sufficient. Shared visual-system changes must follow `../06-product-design-and-discovery/47-visual-design-system-and-art-direction.md`. Interaction changes must verify immediate feedback, pending/success/failure states, keyboard or touch operation, cancellation/recovery where relevant, reduced motion, and lifecycle cleanup in accordance with `../06-product-design-and-discovery/48-interaction-motion-and-microinteractions.md`. The actual rendered interface must be inspected at representative viewports and states.

## Red Flags & Anti-Patterns

The following failures are especially relevant to this document's subject: **definition of done**. Apply these checks alongside the detailed rules above.

| What not to do | Why it is wrong | Correct alternative |
|---|---|---|
| Bypass the documented contract or boundary | The rule exists to protect a concrete correctness, security, maintainability, or operational property; bypassing it reintroduces that failure mode. | Follow the documented contract. If it does not fit, identify the conflict, document evidence, and propose a narrowly scoped change to the rule. |
| Copy an example without checking the current project context | Examples can be version-specific or depend on assumptions that do not hold in this repository. | Inspect the project profile, current implementation, dependency versions, and relevant tests before adapting an example. |
| Silence a warning or failure without fixing its cause | Suppression hides evidence and makes future regressions harder to diagnose. | Fix the root cause; if suppression is unavoidable, keep it narrow, explain it, and obtain the required review. |
| Add abstraction, configuration, or tooling without a demonstrated need | Unnecessary machinery increases cognitive load and creates additional failure modes. | Prefer the smallest design that satisfies current requirements; introduce reusable machinery only when a real repeated need is demonstrated. |
| Verify only the happy path | Boundary, failure, permission, lifecycle, and recovery defects remain undetected. | Test the relevant success, invalid, denied, empty, partial, failure, retry, and recovery cases for the change. |
| Claim compliance without evidence | A written rule or agent assertion does not prove the implementation follows it. | Provide concrete code inspection, test output, runtime evidence, or review findings appropriate to the claim. |
