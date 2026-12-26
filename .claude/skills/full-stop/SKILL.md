---
name: full-stop
description: Run the final adversarial pre-PR gate and stop when any required evidence is missing.
disable-model-invocation: true
---

# Full Stop

## Purpose
A hard stop before a PR, release or handoff. It is not a ceremonial checklist.

## Gate
- Requirements and acceptance criteria are approved and traceable.
- Diff contains only authorized scope; no user changes lost.
- Architecture and dependency rules are respected.
- Security, authorization and tenant isolation are tested where relevant.
- Tests prove behavior, including negative/boundary cases.
- Lint, typecheck, build, test and repository-specific CI commands actually ran.
- UI changes were exercised in a real browser/device when available; screenshots represent the current build.
- Accessibility and responsive states were checked where relevant.
- Independent review has no unresolved critical/high findings.
- Documentation, ADRs, migrations and rollout notes are accurate.
- Secrets, generated files and unrelated changes are absent.
- Evidence and remaining limitations are recorded.

## Decision
Return PASS only when every mandatory gate has observed evidence. Otherwise return BLOCKED with exact missing evidence and smallest next action. Never waive a gate silently.

## Red Flags & Anti-Patterns

- **Skipping repository discovery:** this creates assumptions that conflict with actual code and decisions. Inspect first.
- **Treating instructions as evidence:** prose cannot prove a test, command, browser flow or remote action succeeded. Capture observed results.
- **Expanding scope silently:** stop, explain the impact and obtain approval.
- **Inventing tool capability or results:** detect available tools and report limitations honestly.
- **Ignoring project rules or ADRs:** follow approved project decisions unless the user explicitly authorizes a decision review.

## Composition and handoffs

verify, code-review, unslop, show-me-your-work
