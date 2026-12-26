---
name: reconnaissance
description: Map an unfamiliar codebase and gather evidence before planning or editing.
user-invocable: false
---

# Reconnaissance

## Procedure
1. Read the root instructions and project profile.
2. Map the repository tree, package boundaries, entry points, scripts, tests, CI and runtime composition.
3. Trace the requested capability from entry point through application/domain and infrastructure boundaries.
4. Identify naming conventions, shared language, existing patterns, test fixtures and known constraints.
5. Inspect callers and dependants before proposing a change.
6. Record findings with file paths and symbols; distinguish confirmed facts from assumptions.
7. Recommend the smallest relevant set of specialist rules and skills to load.
8. Do not modify files during reconnaissance unless explicitly asked.

## Red Flags & Anti-Patterns

- **Skipping repository discovery:** this creates assumptions that conflict with actual code and decisions. Inspect first.
- **Treating instructions as evidence:** prose cannot prove a test, command, browser flow or remote action succeeded. Capture observed results.
- **Expanding scope silently:** stop, explain the impact and obtain approval.
- **Inventing tool capability or results:** detect available tools and report limitations honestly.
- **Ignoring project rules or ADRs:** follow approved project decisions unless the user explicitly authorizes a decision review.
