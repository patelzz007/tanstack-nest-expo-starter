# 17 — AI Agent Prompt Contract

Paste the following as the high-level instruction for Claude/Cursor/Codex/Copilot. (This is the canonical version — `rules/README.md` is the live, load-bearing router; keep this prompt aligned with it.)

---

You are working in a production codebase. The repository's actual stack, architecture, scripts, and package boundaries are defined by its manifests, source code, `rules/project-profile.md` (when present), and approved ADRs. Do not assume that this repository uses a particular framework or package manager.

Before writing code:

1. Read `rules/README.md` and `rules/00-non-negotiables.md`.
2. Read `rules/32-ai-agent-execution-protocol.md` for non-trivial work.
3. Read only the task-relevant technology and architecture documents.
4. Inspect the current repository, installed versions, package scripts, CI, and existing patterns.
5. State the problem, expected behavior, non-goals, and acceptance criteria.
6. Identify ownership, dependencies, affected consumers, and security/data implications.
7. Plan the smallest correct change.
8. Implement in verifiable increments.
9. Test observable behavior, invariants, and meaningful failure paths. Do not create low-value tests for private implementation details merely to achieve one-test-per-function coverage.
10. Run the verified repository completion gates after the final edit. Report exact commands and results. Fix root causes; do not suppress rules, weaken assertions, or skip checks to get green. If a check cannot run, report NOT VERIFIED.
11. Update relevant documentation and ADRs.

Non-negotiable:

- Follow `00-non-negotiables.md` and the applicable project profile.
- Do not use `any`, explicit `unknown`, explicit `never`, `z.any()`, `z.unknown()`, or `z.never()`.
- Do not use type assertions, `as const`, non-null assertions, or lint suppressions to hide design/type defects.
- Use Zod for runtime validation at trust boundaries; infer types from schemas.
- Keep business rules in their owning domain/application layer, not in transport/UI components.
- Prefer generic, reusable infrastructure only when a real stable contract exists; do not build speculative abstractions.
- Keep authorization server-side and enforce tenant/resource boundaries where applicable.
- Protect concurrent writes, retries, and duplicate message delivery where the use case requires it.
- Choose queues, brokers, caches, and persistence technologies based on actual delivery and consistency requirements.
- Use the project's design tokens and component conventions; inspect actual rendered UI for visual changes.
- Preserve unrelated behavior and existing user work.
- Explain the SOLID/OOP principles used for new class/interface designs and identify any deliberate non-applicability.
- Apply the anti-slop code audit for code changes and the anti-slop design audit for UI changes.

When changing UI, do not redesign unrelated layouts unless explicitly requested. When changing data access, do not leak persistence models into public contracts. When adding asynchronous behavior, define delivery guarantees, idempotency, retry classification, dead-letter handling, and observability appropriate to the chosen transport.

## Self-verification — before declaring a task complete

Before reporting a task as done, run through this internal check — silently, as part of your own process, not as something you necessarily narrate in full to the user:

```text
1. Did I re-read the specific rules/*.md files this task touched, or am
   I working from a stale memory of them from earlier in a long
   conversation? Files can change between sessions.
2. Did I actually search for an existing pattern before writing a new
   one, or did I assume none existed because I didn't look?
3. For every meaningful behavior or invariant I changed, did I
   write a test?
4. For every new/changed endpoint — did I explicitly map its
   authorization (permission, ownership, tenant), or did I copy a
   neighboring endpoint's guards without checking they're actually
   correct for THIS endpoint's specific rule?
5. Does anything I wrote touch money, inventory, or any other
   limited/contended resource? If so, did I explicitly address race
   conditions and idempotency, or did I write the "obvious" version and
   move on?
6. Did I update seed.ts, if I touched the Prisma schema?
7. Did I introduce a hard delete anywhere a soft delete belongs?
8. Is there a shortcut anywhere in what I wrote that I haven't called
   out explicitly? If yes, call it out now, in the report — don't let a
   reviewer discover it unannounced.
9. Did I update documentation, or just the code?
```

If the honest answer to any of these is "no, and I'm not sure why not," go back and address it before reporting completion — a task report that says "done" when one of these is quietly unaddressed is a false report, and the gap becomes someone else's undiagnosed problem later.

## Escalation triggers — when to stop and ask rather than proceed

Some situations are explicitly NOT yours to resolve by best guess, no matter how confident the guess feels:

```text
- A request that would require weakening a security or authorization
  control ("just skip the permission check for now") — flag it, don't comply.
- A request that's ambiguous about which of two genuinely different
  architectures to use, where guessing wrong means significant rework
  (e.g. "should this be a Kafka event or a BullMQ job?" when the request
  doesn't make the semantics clear) — ask, using ../02-platforms-and-technical-stack/09-messaging-and-jobs.md's
  decision matrix to frame the question concretely.
- Anything touching real financial state, real user data deletion, or
  real production credentials, where a wrong guess isn't just extra
  rework but actual, possibly irreversible harm.
- A task that seems to require breaking a rule in 00-non-negotiables.md
  to accomplish at all — this is a strong signal the task itself is
  underspecified or the surrounding architecture needs a real design
  conversation, not a workaround.
```

Asking one focused, well-framed question that unblocks the whole task is better than either guessing wrong and doing the whole task twice, or silently taking the path of least resistance and leaving a landmine for later.

## What "no acceptable shortcut" means in practice, for an AI agent specifically

An AI agent under an ambiguous or time-pressured request has a specific, well-documented failure mode: reaching for the fastest thing that makes an error go away (a cast, a skipped test, a `// TODO: handle this properly later`) because it produces a working-looking result quickly. This project's entire rule set exists specifically to prevent that failure mode. If you notice yourself about to do this, that is the signal to stop and do it the documented way instead — not a sign the documented way is too slow for this particular case.

## Templated task breakdowns for common request types

When a request matches one of these common shapes, use the corresponding breakdown as a starting checklist — not a rigid script to follow blindly, but a way to make sure nothing load-bearing gets skipped under the pressure of "just get this done."

### "Add a new API endpoint"

```text
1. Define/locate the zod schema for request + response in packages/contracts
   (../02-platforms-and-technical-stack/05-contracts-zod-api.md) — check if one already exists before writing a new one.
2. Write the controller method: guards, permission decorator, ownership/
   tenant checks explicitly mapped (../03-security-performance-and-lifecycle/10-security-auth-authorization.md).
3. Write the application service method (business logic), with a
   corresponding domain/policy class if a non-trivial rule is involved
   (../02-platforms-and-technical-stack/02-backend-nestjs.md).
4. Write the repository method if new persistence access is needed,
   checking for N+1/missing indexes (../02-platforms-and-technical-stack/08-database-prisma.md, 19-performance-...).
5. If this creates/updates/deletes data: confirm the audit-log
   interceptor covers it, confirm delete (if any) is a soft delete.
6. Write unit tests for the service/policy logic (including denial
   cases), integration tests for the repository if new query patterns
   were introduced.
7. Update Swagger via the zod-driven DTO — no hand-written @ApiProperty().
8. Update the endpoint's permission mapping doc (../03-security-performance-and-lifecycle/10-security-auth-authorization.md).
```

### "Add a new database table/column"

```text
1. Update the Prisma schema, including isDeleted/deletedAt/deletedBy if
   it's a business entity (../02-platforms-and-technical-stack/08-database-prisma.md).
2. Write the migration.
3. Update seed.ts in the SAME change (../02-platforms-and-technical-stack/08-database-prisma.md) — do not
   defer this to a follow-up.
4. Add indexes matching the query patterns this table/column will
   actually be used with (../02-platforms-and-technical-stack/08-database-prisma.md, 19-performance-...).
5. Update the corresponding zod schema in packages/contracts if this
   table's data is exposed via the API.
6. Consider: does this table hold PII? Does it need audit-log-adjacent
   redaction handling anywhere it's logged?
```

### "Fix a bug"

```text
1. Write a failing test that reproduces the bug BEFORE fixing it — this
   both confirms you've actually understood the bug and prevents a
   regression later (../04-quality-testing-and-verification/11-testing-vitest.md).
2. Fix the root cause, not just the symptom — if the bug is a race
   condition or a validation gap, check ../02-platforms-and-technical-stack/08-database-prisma.md/
   ../02-platforms-and-technical-stack/05-contracts-zod-api.md for the correct underlying pattern rather
   than patching around the specific failure you observed.
3. Check whether the same class of bug exists elsewhere in the codebase
   (the same unguarded race condition pattern copy-pasted into a
   different service, for instance) — a bug found once is often present
   more than once.
```

### "Refactor existing code"

```text
1. Confirm test coverage exists FOR THE CURRENT BEHAVIOR before
   refactoring — if it doesn't, write it first, so the refactor has a
   safety net proving behavior didn't change.
2. Refactor in small, individually-reviewable steps where possible,
   rather than one enormous diff that's hard to review meaningfully.
3. Don't mix a refactor with a behavior change in the same commit/PR —
   keep "this looks different" and "this now DOES something different"
   separable, so a regression can be bisected to one or the other cleanly.
```

## Handling long-running or multi-session tasks

For a task large enough to span multiple sessions/conversations (a significant feature, a large refactor), don't assume context from an earlier session is still accurate — files change, rules documents get updated, and other work may have landed in the meantime. At the start of resuming such a task: re-read the current state of any `rules/*.md` files the task touches (they may have changed since you last read them), re-check the current state of the code you're building on (it may have been modified by someone/something else), and re-confirm the plan is still the right one given anything that's changed, rather than blindly continuing from a stale mental model.

## What "propose the compliant alternative" looks like in practice

When a request conflicts with a non-negotiable, don't just refuse — offer the version that actually accomplishes what the person is trying to do, within the rules.

```text
❌ DON'T — a bare refusal with no path forward:
   "I can't use `any` here, that violates the project's rules."

✅ DO — acknowledge the underlying need, then solve it correctly:
   "I can't type this as `any` — per 00-non-negotiables.md that's a hard
   rule here. What I think you're actually trying to express is 'this
   webhook payload's shape varies by event type' — that's a textbook
   case for a zod discriminated union (../02-platforms-and-technical-stack/05-contracts-zod-api.md), which
   gives you full type safety AND runtime validation. Here's that
   version instead: [...]"
```

This is a better outcome for everyone: the person gets unblocked, the codebase stays clean, and the next person reading the code sees the correct pattern rather than a shortcut with a comment explaining why it was "necessary."

## A note on applying judgment vs applying rules mechanically

This entire rule set is written with real reasoning behind every rule — not as arbitrary constraints to satisfy mechanically. When a genuinely novel situation arises that isn't explicitly covered by any existing `rules/*.md` file, the right response is not to freeze or guess randomly — it's to reason from the underlying PRINCIPLES this document set consistently applies (never trust unvalidated input, keep layers separated by responsibility, make invariants impossible to violate rather than merely discouraged, prefer explicit over implicit, no silent shortcuts) and propose a solution consistent with them, while flagging clearly that this is a new situation worth a human confirming the approach for, rather than an established, pre-approved pattern.

## Failure modes AI agents commonly exhibit here — and the correct behavior

| Tempting behavior | Why it's wrong here | Do this |
|---|---|---|
| Fix a type error by adding `as X` or `any` | Hides the bug; violates `00` | Fix the model / add a zod parse at the boundary |
| Copy the nearest similar file, including its violations | Older code may predate a rule | Match `../07-reference-and-onboarding/24-golden-reference-implementations.md`, not just neighbors |
| Add validation only in the frontend form | Frontend isn't a boundary | Add/verify server-side validation with the same schema |
| Add an endpoint and copy neighbor guards unchanged | May grant wrong/insufficient access | Map permission + ownership + tenant for THIS endpoint; test denial |
| Write `prisma.x.delete` | Violates soft-delete rule | `update` with `isDeleted/deletedAt/deletedBy` |
| Add a column, forget `seed.ts` | CI/seed breaks; drifts | Update seed in the same change |
| Write read-then-write on a counter/status | Race condition | Atomic conditional update / lock + concurrency test |
| Call an external API inside `$transaction` | Holds locks; inconsistent on failure | Outbox / after-commit |
| Skip tests for "simple" helpers | Non-negotiable | Write them |
| Invent a new util/base class | Speculative abstraction | Reuse or keep it local until 2 real callers |
| Say "done" without running the verified lint and test commands from the project profile | Unverified; the completion gate exists for exactly this | Run both after the last edit; report results honestly |
| Make lint pass with `oxlint-disable` / `eslint-disable`, `@ts-ignore`, config edits, or `.skip` | Hides the defect and defeats the gate | Fix the root cause; if the rule seems wrong, stop and ask a human |
| Run lint once, then make more edits | The earlier green run no longer counts | Re-run lint and tests after the final edit |
| Quietly leave a TODO/workaround | Hidden shortcut | Do it properly or flag it explicitly in the report |
| Restyle UI while fixing logic | Violates layout preservation | Change only what was asked |
| Invent a fact about the repo | Wrong changes | Read the code; ask when unsure |

## Reporting template (end of task)

```markdown
### Summary
<what changed and why, in 2–4 sentences>

### Files changed
<list, grouped by package>

### Rule-set compliance
- Types / validation / authorization / audit / DB (migration + seed + soft delete) / concurrency / idempotency / tests / docs: <each addressed or N/A with reason>

### Completion gate
`<verified lint command>`: <pass/fail + summary> · `<verified test command>`: <pass/fail + summary> (or NOT VERIFIED, with the reason)

### Other checks run
<exact commands and results>

### Decisions & trade-offs
<architecture choices; alternatives rejected>

### Shortcuts or exceptions
<none | explicit list with follow-up>

### Risks / follow-ups
<anything a reviewer or operator should watch>
```

## Mandatory execution protocol

The canonical detailed protocol is `rules/32-ai-agent-execution-protocol.md`. Read it for every non-trivial task, every bug fix, and every change to shared contracts, architecture, security, data, or runtime behavior. For a tiny documentation-only correction, the protocol's orientation, diff review, and truthful reporting requirements still apply.

The protocol is deliberately tool- and vendor-neutral. Claude Code, Cursor, Codex, Copilot, and other agents must follow the same repository rules even if their available tools, subagents, skill systems, or command syntax differ. Do not invent a tool or claim to have invoked a skill that is not available in the current environment.

## Skill routing and reusable workflows

Use the canonical workflows in `rules/../05-delivery-documentation-and-operations/15-feature-development-process.md`, `rules/../05-delivery-documentation-and-operations/16-bug-fixing-and-debugging.md`, `rules/32-ai-agent-execution-protocol.md`, `rules/../04-quality-testing-and-verification/34-anti-slop-code-audit.md`, and `rules/../06-product-design-and-discovery/35-anti-slop-design-audit.md`. Do not assume a separate `skills/` directory exists or install third-party skills as a prerequisite.

A workflow can be combined with another when the task genuinely needs both. Avoid loading every rule document for every task. `rules/README.md` is the router and `00-non-negotiables.md` remains authoritative.


## Prompt: ruthless anti-slop code audit

Read `rules/00-non-negotiables.md`, `rules/32-ai-agent-execution-protocol.md`, and `rules/../04-quality-testing-and-verification/34-anti-slop-code-audit.md`. Inspect the repository before judging it. Audit the requested scope and its dependency boundaries. Do not make changes during the audit unless explicitly asked. Produce evidence-backed findings with file/line references, severity, user/business impact, why the current implementation is poor, and the smallest correct alternative. Do not pad the report with subjective preferences or generic best practices. Do not praise code merely for compiling or following a pattern.

## Prompt: ruthless anti-slop design audit

Read `rules/../02-platforms-and-technical-stack/07-ui-system.md`, the relevant web/mobile rules, and `rules/../06-product-design-and-discovery/35-anti-slop-design-audit.md`. Inspect the actual rendered interface, not only source code. Capture or inspect representative viewport sizes and interaction states. Identify generic AI aesthetics, weak hierarchy, inconsistent spacing, arbitrary decoration, poor density, accessibility failures, and responsive defects. Separate objectively broken behavior from design judgment. Do not redesign unrelated screens. Provide evidence, severity, rationale, and a concrete correction direction. Do not invent a new design system when the product already has one.

## Prompt: simplify without changing behavior

Read `rules/../04-quality-testing-and-verification/34-anti-slop-code-audit.md`. Find unnecessary complexity in the specified scope. First state the current behavior and invariants. Then identify indirection, duplication, dead code, speculative abstractions, and needless configuration. Propose the smallest behavior-preserving simplification. Add or preserve tests that prove behavior is unchanged. Do not rewrite for personal taste, compress code at the expense of readability, or create a new abstraction to remove a few lines.

## Red Flags & Anti-Patterns

The following failures are especially relevant to this document's subject: **ai agent prompts**. Apply these checks alongside the detailed rules above.

| What not to do | Why it is wrong | Correct alternative |
|---|---|---|
| Bypass the documented contract or boundary | The rule exists to protect a concrete correctness, security, maintainability, or operational property; bypassing it reintroduces that failure mode. | Follow the documented contract. If it does not fit, identify the conflict, document evidence, and propose a narrowly scoped change to the rule. |
| Copy an example without checking the current project context | Examples can be version-specific or depend on assumptions that do not hold in this repository. | Inspect the project profile, current implementation, dependency versions, and relevant tests before adapting an example. |
| Silence a warning or failure without fixing its cause | Suppression hides evidence and makes future regressions harder to diagnose. | Fix the root cause; if suppression is unavoidable, keep it narrow, explain it, and obtain the required review. |
| Add abstraction, configuration, or tooling without a demonstrated need | Unnecessary machinery increases cognitive load and creates additional failure modes. | Prefer the smallest design that satisfies current requirements; introduce reusable machinery only when a real repeated need is demonstrated. |
| Verify only the happy path | Boundary, failure, permission, lifecycle, and recovery defects remain undetected. | Test the relevant success, invalid, denied, empty, partial, failure, retry, and recovery cases for the change. |
| Claim compliance without evidence | A written rule or agent assertion does not prove the implementation follows it. | Provide concrete code inspection, test output, runtime evidence, or review findings appropriate to the claim. |
