---
name: retro
description: Run a blameless, evidence-based retrospective and identify durable process or codebase improvements.
disable-model-invocation: true
---

# Retro

## Procedure
1. Gather issue, PR, CI, review, test, verification and progress evidence.
2. Separate facts from interpretations; avoid blame and unsupported causal claims.
3. Identify what went well, friction, escaped defects, rework, delays and missed signals.
4. Find systemic causes: unclear specs, architecture gaps, weak tests, poor tooling, excessive context, unsafe permissions or noisy CI.
5. Propose actions at the strongest durable layer: codebase invariant, type, lint rule, test, CI check, script, then concise instruction.
6. Assign an owner and measurable success signal only when authorized.
7. Update rules/skills only after review; don't turn every incident into more prose.
8. Record unresolved risks and revisit date.

## Red Flags & Anti-Patterns

- **Skipping repository discovery:** this creates assumptions that conflict with actual code and decisions. Inspect first.
- **Treating instructions as evidence:** prose cannot prove a test, command, browser flow or remote action succeeded. Capture observed results.
- **Expanding scope silently:** stop, explain the impact and obtain approval.
- **Inventing tool capability or results:** detect available tools and report limitations honestly.
- **Ignoring project rules or ADRs:** follow approved project decisions unless the user explicitly authorizes a decision review.

## Composition and handoffs

reflect, technical-writing
