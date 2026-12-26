---
name: to-tickets
description: Decompose an approved specification into independently verifiable, dependency-aware issues.
disable-model-invocation: true
---

# To Tickets

## Preconditions
The specification and implementation plan must be approved.

## Procedure
1. Map every requirement and acceptance criterion to one or more issues.
2. Split work into vertical slices that can be reviewed, tested and merged independently.
3. Avoid tickets that only create empty scaffolding unless a genuine dependency requires it.
4. Define dependencies explicitly; identify parallelizable work only where files and contracts do not conflict.
5. Each issue must include context, user/business outcome, scope, non-goals, acceptance criteria, test expectations, relevant rules/ADRs, dependencies and risk.
6. Keep one issue small enough for one focused PR whenever practical.
7. Flag database, auth, tenant isolation, RLS, payment, infrastructure and production-impacting work for human approval.
8. Preview all issue content and destination before creating remote issues. Do not invent tracker IDs or claim creation before confirmation.
9. After creation, record actual issue URLs/IDs in the plan.

## Output
Dependency-aware issue map, execution order, parallelization constraints and creation results.

## Red Flags & Anti-Patterns

- **Skipping repository discovery:** this creates assumptions that conflict with actual code and decisions. Inspect first.
- **Treating instructions as evidence:** prose cannot prove a test, command, browser flow or remote action succeeded. Capture observed results.
- **Expanding scope silently:** stop, explain the impact and obtain approval.
- **Inventing tool capability or results:** detect available tools and report limitations honestly.
- **Ignoring project rules or ADRs:** follow approved project decisions unless the user explicitly authorizes a decision review.

## Composition and handoffs

technical-writing, show-me-your-work
