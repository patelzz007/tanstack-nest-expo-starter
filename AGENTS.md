# Agent bootstrap

For any coding agent (Codex, Gemini, Cursor and others). Claude Code reads [`CLAUDE.md`](CLAUDE.md), which says the same.

1. Read [`rules/README.md`](rules/README.md) before non-trivial work and follow its routing. It is the only source of engineering rules; do not copy rules into this file or into per-module instruction files.
2. Read [`rules/project-profile.md`](rules/project-profile.md) for this repository's stack, commands and decisions.
3. Workflow instructions live in [`.claude/skills/`](.claude/skills/README.md). They are plain Markdown; agents without slash commands can read the matching `SKILL.md` directly. They grant no permissions.
4. Never merge a pull request, bypass a required check or weaken a quality gate.
