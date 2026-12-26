---
name: verify
description: Verify changed behavior through the strongest available deterministic and runtime evidence.
user-invocable: false
---

# Verify

## Evidence hierarchy
Prefer deterministic static checks and tests, then runtime integration, browser/device interaction, and human review. Match evidence to risk.

## Procedure
1. Convert acceptance criteria into a verification matrix.
2. Inspect available scripts, test environments, browser/device tooling, seeded data and observability.
3. Run focused checks first, then required repository gates.
4. Exercise real user journeys and error/empty/loading/permission states for UI changes.
5. Verify persistence, side effects, tenant boundaries and emitted events when relevant.
6. Capture screenshots/logs/results from the current build; scrub secrets and personal data.
7. Record command, environment, result and limitations. Distinguish not run, blocked, failed and passed.
8. Do not claim visual, browser, device or database verification without direct evidence.

## Red Flags & Anti-Patterns

- **Skipping repository discovery:** this creates assumptions that conflict with actual code and decisions. Inspect first.
- **Treating instructions as evidence:** prose cannot prove a test, command, browser flow or remote action succeeded. Capture observed results.
- **Expanding scope silently:** stop, explain the impact and obtain approval.
- **Inventing tool capability or results:** detect available tools and report limitations honestly.
- **Ignoring project rules or ADRs:** follow approved project decisions unless the user explicitly authorizes a decision review.
