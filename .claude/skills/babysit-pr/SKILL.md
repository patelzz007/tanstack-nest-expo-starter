---
name: babysit-pr
description: Monitor an existing pull request, diagnose failed checks and make only authorized corrections.
disable-model-invocation: true
---

# Babysit Pr

## Procedure
1. Verify the exact repository and PR identity; read current status and required checks.
2. Poll only at reasonable intervals and use available event-driven status where possible.
3. Classify failures: code/test, flaky test, infrastructure, permissions, merge conflict, review request or policy gate.
4. Read full logs and reproduce locally when safe. Fix root causes, not symptoms.
5. Make only changes within the approved issue scope. For expanded scope, ask first.
6. Never dismiss reviews, bypass required checks, alter branch protections, force-push shared branches or merge around policy.
7. Re-run relevant verification and report each attempt with evidence.
8. Stop on production/security/data-risk decisions or unclear ownership.

## Red Flags & Anti-Patterns

- **Skipping repository discovery:** this creates assumptions that conflict with actual code and decisions. Inspect first.
- **Treating instructions as evidence:** prose cannot prove a test, command, browser flow or remote action succeeded. Capture observed results.
- **Expanding scope silently:** stop, explain the impact and obtain approval.
- **Inventing tool capability or results:** detect available tools and report limitations honestly.
- **Ignoring project rules or ADRs:** follow approved project decisions unless the user explicitly authorizes a decision review.

## Composition and handoffs

diagnosing-bugs, verify, show-me-your-work
