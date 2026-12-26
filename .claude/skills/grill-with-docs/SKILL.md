---
name: grill-with-docs
description: Interrogate requirements against the existing codebase, glossary, documentation and ADRs before work begins.
disable-model-invocation: true
---

# Grill With Docs

## Objective
Reach shared understanding before implementation. Treat the repository as an existing source of truth, not a blank canvas.

## Procedure
1. Read `CLAUDE.md`, `rules/README.md`, project profile, relevant docs, ADRs, glossary and current implementation.
2. Inspect affected modules and their callers, tests, contracts, data ownership and external dependencies.
3. Ask one focused question at a time. Prioritize user outcome, actors, terminology, invariants, edge cases, permissions, failure behavior, UX states, data lifecycle and non-goals.
4. Do not ask questions already answered by source code or approved documentation. Cite the discovered evidence in the conversation.
5. Challenge contradictions and hidden assumptions. Distinguish facts, hypotheses and decisions.
6. Maintain a domain glossary using the project's chosen location. Propose ADRs only for durable architectural decisions.
7. Summarize requirements, non-goals, constraints, open questions and acceptance examples.
8. Stop for user confirmation before converting uncertain assumptions into commitments.

## Outputs
A decision record, glossary/ADR updates proposed or made only within authorized scope, and a concise readiness assessment. Never implement during the grilling phase.

## Red Flags & Anti-Patterns

- **Skipping repository discovery:** this creates assumptions that conflict with actual code and decisions. Inspect first.
- **Treating instructions as evidence:** prose cannot prove a test, command, browser flow or remote action succeeded. Capture observed results.
- **Expanding scope silently:** stop, explain the impact and obtain approval.
- **Inventing tool capability or results:** detect available tools and report limitations honestly.
- **Ignoring project rules or ADRs:** follow approved project decisions unless the user explicitly authorizes a decision review.

## Composition and handoffs

interrogate, architect, technical-writing
