# Skill design brief: to tickets

**Status:** Historical design brief; first-party executable implementation lives under `.claude/skills/` when a matching skill exists.

## Intended outcome
Decompose an approved specification into one-issue/one-PR implementation slices with dependencies, risk, ownership, test-first expectations and evidence requirements.

## Required design work
Before implementation, inspect repository conventions and available tools; define trigger, inputs, outputs, permissions, side effects, approval gates, failure/recovery behavior, evidence, acceptance tests and dependencies. Challenge whether this should be a skill, a normal rule, a deterministic script or a CI check.

## Approval requirement
Present the completed skill specification and proposed file tree to the user. The v13 skill batch has been approved. Use the matching first-party implementation under `.claude/skills/`; do not install or copy upstream skill files.
