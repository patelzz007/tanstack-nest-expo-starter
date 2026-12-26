---
name: tdd
description: Apply disciplined red-green-refactor testing to one behavior or vertical slice.
user-invocable: false
---

# Tdd

## Red → Green → Refactor
1. Identify one externally observable behavior and its contract.
2. Inspect existing test conventions and choose the narrowest meaningful test level.
3. Write a failing test that fails for the intended reason; observe the failure.
4. Implement the smallest change that makes it pass.
5. Run the focused test and observe success.
6. Refactor without changing behavior; rerun tests.
7. Add boundary, invalid-input, authorization, concurrency and failure tests proportionate to risk.
8. Avoid testing private implementation details, mocking the behavior under test, snapshot-only assertions and tests that pass before implementation.
9. If a test cannot be run, state that explicitly; never manufacture red/green evidence.

## Red Flags & Anti-Patterns

- **Skipping repository discovery:** this creates assumptions that conflict with actual code and decisions. Inspect first.
- **Treating instructions as evidence:** prose cannot prove a test, command, browser flow or remote action succeeded. Capture observed results.
- **Expanding scope silently:** stop, explain the impact and obtain approval.
- **Inventing tool capability or results:** detect available tools and report limitations honestly.
- **Ignoring project rules or ADRs:** follow approved project decisions unless the user explicitly authorizes a decision review.
