---
name: triage
description: Classify incoming work and move it through an explicit, evidence-based triage state machine.
disable-model-invocation: true
---

# Triage

## State machine
`New → Needs information → Ready → Approved → In progress → Verified → Closed` (adapt labels to the actual tracker).

## Procedure
1. Inspect existing issue state, labels, comments, linked PRs and project conventions.
2. Classify type, severity, impact, reproducibility, risk, ownership and dependencies.
3. For bugs, require a reproducible symptom or mark the missing evidence.
4. For features, identify user outcome and whether discovery/specification is needed.
5. Check duplicates and related work before creating anything.
6. Recommend priority with rationale; never silently change team policy or assign people.
7. Preview proposed state/label/assignee changes and ask before remote mutations.
8. Record why an issue is blocked or ready; do not mark ready while acceptance criteria are ambiguous.

## Red Flags & Anti-Patterns

- **Skipping repository discovery:** this creates assumptions that conflict with actual code and decisions. Inspect first.
- **Treating instructions as evidence:** prose cannot prove a test, command, browser flow or remote action succeeded. Capture observed results.
- **Expanding scope silently:** stop, explain the impact and obtain approval.
- **Inventing tool capability or results:** detect available tools and report limitations honestly.
- **Ignoring project rules or ADRs:** follow approved project decisions unless the user explicitly authorizes a decision review.

## Composition and handoffs

interrogate, technical-writing
