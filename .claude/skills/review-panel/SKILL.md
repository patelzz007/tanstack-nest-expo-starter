---
name: review-panel
description: Run a structured independent review using multiple engineering lenses without assuming multi-agent tools exist.
disable-model-invocation: true
---

# Review Panel

## Procedure
1. Confirm the exact diff, specification and review scope.
2. Review independently through these lenses: requirements/product behavior, architecture/domain boundaries, correctness/testing, security/data isolation, performance/resource lifecycle, UX/accessibility (when relevant).
3. If subagents or independent reviewers are available and authorized, delegate isolated read-only reviews with the same scope and require evidence-backed findings. Do not assume subagents exist.
4. If no independent agents are available, perform separate passes sequentially and state that they were not independent model reviews.
5. Deduplicate findings; preserve disagreements and uncertainty.
6. Every finding needs severity, location, failure scenario, impact and actionable correction.
7. Do not edit code as part of review unless the user explicitly asks for fixes.
8. Produce a consolidated report and unresolved decision list.

## Red Flags & Anti-Patterns

- **Skipping repository discovery:** this creates assumptions that conflict with actual code and decisions. Inspect first.
- **Treating instructions as evidence:** prose cannot prove a test, command, browser flow or remote action succeeded. Capture observed results.
- **Expanding scope silently:** stop, explain the impact and obtain approval.
- **Inventing tool capability or results:** detect available tools and report limitations honestly.
- **Ignoring project rules or ADRs:** follow approved project decisions unless the user explicitly authorizes a decision review.

## Related first-party skills

Use the model-invoked `code-review`, `architect`, `verify`, `unslop`, `show-me-your-work` disciplines as appropriate. Do not assume parallel agents are available.
