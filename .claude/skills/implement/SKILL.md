---
name: implement
description: Implement one approved issue in a controlled, isolated change with atomic progress tracking.
disable-model-invocation: true
---

# Implement

## Preconditions
One approved issue/specification, cleanly understood repository state, and explicit permission for any external side effect.

## Procedure
1. Read project rules, profile, relevant ADRs, issue and acceptance criteria.
2. Inspect Git status, current branch, uncommitted user changes and available worktree conventions. Never overwrite user work.
3. Use an isolated worktree/branch when the repository supports it and the task benefits from isolation. Confirm target path and branch before creating.
4. Identify affected modules, invariants, dependency boundaries and smallest vertical slice.
5. Create/update the hierarchical plan. Execute one atomic task at a time.
6. Apply `tdd` for behavior changes; implement the smallest coherent change; avoid unrelated refactoring.
7. After every atomic task, update both implementation plan and progress report with status, files, evidence, blockers and next task.
8. Apply `verify`, `code-review` and `show-me-your-work` before declaring completion.
9. Do not commit, push, create PRs, merge, migrate shared data or deploy unless authorized.
10. Stop and report if requirements conflict, tests expose unrelated defects, scope expands, or a high-risk decision is needed.

## Completion
All acceptance criteria have evidence, required quality gates pass, the diff is scoped, and residual risks are disclosed.

## Red Flags & Anti-Patterns

- **Skipping repository discovery:** this creates assumptions that conflict with actual code and decisions. Inspect first.
- **Treating instructions as evidence:** prose cannot prove a test, command, browser flow or remote action succeeded. Capture observed results.
- **Expanding scope silently:** stop, explain the impact and obtain approval.
- **Inventing tool capability or results:** detect available tools and report limitations honestly.
- **Ignoring project rules or ADRs:** follow approved project decisions unless the user explicitly authorizes a decision review.

## Composition and handoffs

tdd, verify, code-review, show-me-your-work
