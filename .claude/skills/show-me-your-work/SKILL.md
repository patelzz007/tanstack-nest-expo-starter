---
name: show-me-your-work
description: Produce traceable evidence for claims, verification and implementation decisions.
user-invocable: false
---

# Show Me Your Work

## Evidence ledger
For each meaningful claim, record:
- Claim or acceptance criterion.
- Evidence type (test, command, browser/device, DB, CI, review, source inspection).
- Exact command or reproducible path where applicable.
- Observed result and environment.
- Timestamp/commit where available.
- Limitations and what was not verified.

Never substitute an intention, generated report, or model confidence for observed evidence. Redact secrets and sensitive data.

## Red Flags & Anti-Patterns

- **Skipping repository discovery:** this creates assumptions that conflict with actual code and decisions. Inspect first.
- **Treating instructions as evidence:** prose cannot prove a test, command, browser flow or remote action succeeded. Capture observed results.
- **Expanding scope silently:** stop, explain the impact and obtain approval.
- **Inventing tool capability or results:** detect available tools and report limitations honestly.
- **Ignoring project rules or ADRs:** follow approved project decisions unless the user explicitly authorizes a decision review.
