---
name: improve-codebase-architecture
description: Survey a codebase for evidence-backed opportunities to improve module boundaries and reduce complexity.
disable-model-invocation: true
---

# Improve Codebase Architecture

## Objective
Find concrete opportunities to make the codebase easier to understand and change. This is a survey, not an automatic rewrite.

## Procedure
1. Map modules, dependency graph, public interfaces, ownership, test seams and runtime boundaries.
2. Look for shallow modules, leakage across layers, cyclic dependencies, duplicated policy, oversized modules, unclear names, excessive indirection and framework/ORM leakage.
3. Check actual change history and tests when available; distinguish recurring friction from aesthetic preference.
4. Rank candidates by user/business impact, change frequency, risk reduction, confidence and implementation cost.
5. For each candidate show current evidence, proposed boundary, expected simplification, migration steps, risks and a smaller alternative.
6. Do not refactor automatically. Grill the user on the selected candidate and produce an approved spec first.
7. Prefer deep modules with small interfaces; avoid creating abstraction layers without a demonstrated reason.

## Red Flags & Anti-Patterns

- **Skipping repository discovery:** this creates assumptions that conflict with actual code and decisions. Inspect first.
- **Treating instructions as evidence:** prose cannot prove a test, command, browser flow or remote action succeeded. Capture observed results.
- **Expanding scope silently:** stop, explain the impact and obtain approval.
- **Inventing tool capability or results:** detect available tools and report limitations honestly.
- **Ignoring project rules or ADRs:** follow approved project decisions unless the user explicitly authorizes a decision review.

## Composition and handoffs

architect, unslop, show-me-your-work
