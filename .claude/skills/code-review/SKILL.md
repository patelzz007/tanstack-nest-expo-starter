---
name: code-review
description: Review a change independently for correctness, security, maintainability and regression risk.
user-invocable: false
---

# Code Review

## Independent review stance
Review the diff as if authored by someone else. Do not assume the implementation is correct because tests pass.

## Review order
1. Requirement mismatch and missing acceptance cases.
2. Security, authz/authn, tenant isolation, data exposure and input validation.
3. Correctness, state transitions, concurrency, transactions, idempotency and failure handling.
4. Architecture boundaries, domain invariants and dependency direction.
5. Data integrity, migrations, performance and resource lifecycle.
6. Tests quality and false confidence.
7. Maintainability, naming, complexity and UX regressions.

## Findings
Each finding must include severity, exact file/line or symbol, concrete failure scenario, impact and actionable fix. Separate blockers from suggestions. Do not invent issues. If no findings, state review scope and residual blind spots.

## Red Flags & Anti-Patterns

- **Skipping repository discovery:** this creates assumptions that conflict with actual code and decisions. Inspect first.
- **Treating instructions as evidence:** prose cannot prove a test, command, browser flow or remote action succeeded. Capture observed results.
- **Expanding scope silently:** stop, explain the impact and obtain approval.
- **Inventing tool capability or results:** detect available tools and report limitations honestly.
- **Ignoring project rules or ADRs:** follow approved project decisions unless the user explicitly authorizes a decision review.
