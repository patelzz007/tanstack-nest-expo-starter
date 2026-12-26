---
name: diagnosing-bugs
description: Diagnose a defect through reproducible evidence and root-cause analysis before changing code.
user-invocable: false
---

# Diagnosing Bugs

## Root-cause loop
1. Capture expected vs actual behavior, environment, reproduction steps and recent changes.
2. Reproduce before editing; minimize the failing case.
3. Trace data/control flow across boundaries and inspect logs/metrics/state.
4. Form competing hypotheses and design the cheapest discriminating experiment.
5. Identify the root cause with evidence; do not patch the first suspicious line.
6. Add a regression test that fails before the fix.
7. Apply the smallest root-cause correction; rerun focused and broader checks.
8. Check adjacent failure modes and document any environment limitation.
9. If not reproducible, report what was tried and ask for the missing evidence.

## Red Flags & Anti-Patterns

- **Skipping repository discovery:** this creates assumptions that conflict with actual code and decisions. Inspect first.
- **Treating instructions as evidence:** prose cannot prove a test, command, browser flow or remote action succeeded. Capture observed results.
- **Expanding scope silently:** stop, explain the impact and obtain approval.
- **Inventing tool capability or results:** detect available tools and report limitations honestly.
- **Ignoring project rules or ADRs:** follow approved project decisions unless the user explicitly authorizes a decision review.
