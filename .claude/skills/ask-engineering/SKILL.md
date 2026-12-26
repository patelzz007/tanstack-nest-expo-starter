---
name: ask-engineering
description: Route a request to the smallest appropriate first-party engineering workflow.
disable-model-invocation: true
---

# Ask Engineering

## Routing procedure
1. Classify the request: discovery, feature, bug, architecture, cleanup, verification, release, retrospective, or skill maintenance.
2. Inspect the project profile and applicable rules before choosing a workflow.
3. If requirements are unclear, recommend `/grill-with-docs`; do not jump to implementation.
4. If the task is already specified, route to the smallest relevant skill.
5. Explain why the route fits and what artifact or evidence it should produce.
6. Do not invoke multiple broad workflows merely to appear thorough.

## Routing map
- Ambiguous product/engineering request → `grill-with-docs`.
- Approved requirements needing a formal contract → `to-spec`.
- Approved spec needing issue decomposition → `to-tickets`.
- One approved issue → `implement` (which applies `tdd`, `verify`, and `code-review` as relevant).
- Defect with unknown cause → `diagnosing-bugs`.
- Architecture survey → `improve-codebase-architecture`.
- Pre-PR gate → `full-stop`, then `file-pr`.
- Existing PR → `babysit-pr`.
- Completed milestone → `retro`.
- Verification inventory → `verification-map` or `maintain-verification-map`.

## Output
State the chosen workflow, why it is appropriate, prerequisites, and the next user decision if one is required.

## Red Flags & Anti-Patterns

- **Skipping repository discovery:** this creates assumptions that conflict with actual code and decisions. Inspect first.
- **Treating instructions as evidence:** prose cannot prove a test, command, browser flow or remote action succeeded. Capture observed results.
- **Expanding scope silently:** stop, explain the impact and obtain approval.
- **Inventing tool capability or results:** detect available tools and report limitations honestly.
- **Ignoring project rules or ADRs:** follow approved project decisions unless the user explicitly authorizes a decision review.
