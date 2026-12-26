# Skill research and provenance

## Purpose

This document records the conceptual references used to design this repository's first-party Claude Code skill system. It is not an instruction to install, fork, mirror, or synchronize those projects.

## References reviewed

- Matt Pocock, **Skills for Real Engineers**: https://github.com/mattpocock/skills
- Lauren Tan (@poteto), **pstack** in Cursor's plugin ecosystem: https://github.com/cursor/plugins/tree/main/pstack
- Claude Code adaptation reference for pstack: https://github.com/PickleBoxer/pstack

## Concepts independently adopted

### From Matt Pocock's public workflow concepts
- Keep skills small, composable and adaptable rather than handing the entire development lifecycle to one opaque process.
- Separate user-invoked orchestration from model-invoked reusable disciplines.
- Grill requirements and establish shared domain language before implementation.
- Keep glossary and ADR knowledge current.
- Connect specification, issue decomposition, implementation, TDD, debugging and independent review.
- Improve module depth and codebase design continuously instead of accepting agent-generated complexity.

### From Lauren Tan (@poteto)'s pstack concepts
- Provide a coherent operating mode and task router.
- Make the agent explain how and why, interrogate ambiguity, and use architecture discipline.
- Emphasize verification, evidence, anti-slop, technical writing and reflection.
- Treat verification as a maintained map of real product features, not a one-time test command.
- Prefer deterministic enforcement and durable codebase improvements over ever-growing prose instructions.

### Combined with this toolkit's existing requirements
- DDD + Hexagonal Architecture + selective CQRS.
- Multi-tenancy, authorization and database-enforced isolation.
- Strict security, test quality, anti-slop code/design audits and UX-first implementation.
- Hierarchical implementation plans and progress updates after every atomic task.
- Evidence-complete PRs and risk-gated merges.
- User ownership of all executable skills, supporting assets and changes.

## Originality and ownership boundary

All `.claude/skills/**/SKILL.md` files in this toolkit are independently authored for this repository. They do not reproduce upstream skill text, code, prompts, scripts, agent definitions, plugin metadata or runtime modifications. The upstream repositories are not dependencies. Do not add automatic upstream synchronization.

When future revisions consult these references, record the date and concepts reviewed, then independently evaluate whether they fit current project rules and architecture. Existing user-approved ADRs and project decisions take precedence over any external idea.

## Review date

2026-12-26
