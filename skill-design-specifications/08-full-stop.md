# Skill design brief: full stop

**Status:** Historical design brief; first-party executable implementation lives under `.claude/skills/` when a matching skill exists.

## Intended outcome
Apply the final pre-PR gate: inspect diff, status, tests, build, lint, types, security, docs, acceptance criteria, risk and evidence. Fail closed on missing required evidence.

## Required design work
Before implementation, inspect repository conventions and available tools; define trigger, inputs, outputs, permissions, side effects, approval gates, failure/recovery behavior, evidence, acceptance tests and dependencies. Challenge whether this should be a skill, a normal rule, a deterministic script or a CI check.

## Approval requirement
Present the completed skill specification and proposed file tree to the user. The v13 skill batch has been approved. Use the matching first-party implementation under `.claude/skills/`; do not install or copy upstream skill files.
