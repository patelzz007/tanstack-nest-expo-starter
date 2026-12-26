---
name: file-pr
description: Create an evidence-complete pull request for the current approved change.
disable-model-invocation: true
---

# File Pr

## Preconditions
`full-stop` passed; branch and remote are verified; user authorized PR creation.

## Procedure
1. Confirm repository, base branch, head branch, diff, status and commit history.
2. Compose title and description around user outcome, implementation summary, scope and non-goals.
3. Include linked issue(s), acceptance criteria mapping, tests/checks with actual results, screenshots/video where useful, migration/rollback notes and known limitations.
4. State checks not run and why; never imply they passed.
5. Inspect for secrets or sensitive data in diffs and artifacts.
6. Preview final PR content and target repository/base branch.
7. Create the PR only with authorization and verified tooling.
8. Capture actual PR URL/number and report status. Do not enable auto-merge unless explicitly authorized and policy permits.

## Red Flags & Anti-Patterns

- **Skipping repository discovery:** this creates assumptions that conflict with actual code and decisions. Inspect first.
- **Treating instructions as evidence:** prose cannot prove a test, command, browser flow or remote action succeeded. Capture observed results.
- **Expanding scope silently:** stop, explain the impact and obtain approval.
- **Inventing tool capability or results:** detect available tools and report limitations honestly.
- **Ignoring project rules or ADRs:** follow approved project decisions unless the user explicitly authorizes a decision review.

## Composition and handoffs

full-stop is user-invoked; do not invoke it as a nested user skill. Require its recorded PASS evidence before PR creation.
