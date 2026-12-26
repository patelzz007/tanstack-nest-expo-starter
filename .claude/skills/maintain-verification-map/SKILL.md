---
name: maintain-verification-map
description: Revalidate the existing feature verification map and report drift or proven defects.
disable-model-invocation: true
---

# Maintain Verification Map

## Refresh loop
1. Read the existing feature map and identify last verified commit.
2. Detect changed routes, screens, API contracts, permissions, domain events and schema.
3. Reconcile additions, removals and behavior changes against source code.
4. Re-run checks for affected features using available tools.
5. Report drift, unverified features and concrete defects separately.
6. Fix only defects within approved scope; otherwise open a proposed issue.
7. Update last-verified metadata only for features actually exercised.
8. Never open PRs, deploy, or mutate production as an automatic side effect.

## Red Flags & Anti-Patterns

- **Skipping repository discovery:** this creates assumptions that conflict with actual code and decisions. Inspect first.
- **Treating instructions as evidence:** prose cannot prove a test, command, browser flow or remote action succeeded. Capture observed results.
- **Expanding scope silently:** stop, explain the impact and obtain approval.
- **Inventing tool capability or results:** detect available tools and report limitations honestly.
- **Ignoring project rules or ADRs:** follow approved project decisions unless the user explicitly authorizes a decision review.

## Composition and handoffs

verify, diagnosing-bugs, show-me-your-work
