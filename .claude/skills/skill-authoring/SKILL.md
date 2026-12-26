---
name: skill-authoring
description: Design, implement and test repository-owned Claude Code skills under the first-party ownership policy.
user-invocable: false
---

# Skill Authoring

## First-party skill lifecycle
1. Read rule 53 and inspect current `.claude/skills/`, CLAUDE.md, rule routing and existing scripts.
2. Define a single responsibility, trigger, invocation class (user-invoked or model-invoked), inputs, outputs, boundaries and failure behavior.
3. Compare with existing skills; merge or extend rather than duplicate.
4. Specify allowed reads/writes, external side effects, permission gates and evidence.
5. Author original instructions. Public references may inform concepts, never copy another author's skill text or implementation.
6. Use `disable-model-invocation: true` for explicit orchestrators that should only run when called by the user; use `user-invocable: false` for supporting skills intended for model invocation. Confirm frontmatter against current Claude Code documentation.
7. Put deterministic checks in scripts/tests, not prose-only instructions. Keep `SKILL.md` focused and load references only when needed.
8. Test positive, negative, ambiguous, missing-tool, permission-denied and interrupted cases.
9. Update registry, docs, tests and changelog; run validation.
10. Do not create, delete, publish or enable skills outside approved scope.

## Red Flags & Anti-Patterns

- **Skipping repository discovery:** this creates assumptions that conflict with actual code and decisions. Inspect first.
- **Treating instructions as evidence:** prose cannot prove a test, command, browser flow or remote action succeeded. Capture observed results.
- **Expanding scope silently:** stop, explain the impact and obtain approval.
- **Inventing tool capability or results:** detect available tools and report limitations honestly.
- **Ignoring project rules or ADRs:** follow approved project decisions unless the user explicitly authorizes a decision review.
