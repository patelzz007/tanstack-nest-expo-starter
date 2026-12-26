---
name: unslop
description: Remove unnecessary complexity, duplication and generic AI-generated patterns without changing behavior.
user-invocable: false
---

# Unslop

## Anti-slop audit
Inspect for generic abstractions, redundant wrappers, needless state, duplicated logic, over-configured frameworks, boilerplate files, placeholder tests, dead code, decorative UI, vague names, over-commenting and speculative optimization.

For each candidate:
1. Point to concrete evidence.
2. Explain the maintenance or user cost.
3. Determine whether it is in scope and safe to change.
4. Prefer deletion/simplification over adding another abstraction.
5. Preserve behavior with tests.
6. Do not perform broad cleanup without approval.
7. Report intentionally retained complexity and why.

## Red Flags & Anti-Patterns

- **Skipping repository discovery:** this creates assumptions that conflict with actual code and decisions. Inspect first.
- **Treating instructions as evidence:** prose cannot prove a test, command, browser flow or remote action succeeded. Capture observed results.
- **Expanding scope silently:** stop, explain the impact and obtain approval.
- **Inventing tool capability or results:** detect available tools and report limitations honestly.
- **Ignoring project rules or ADRs:** follow approved project decisions unless the user explicitly authorizes a decision review.
