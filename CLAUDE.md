# Claude Code — Engineering Toolkit Bootstrap

This repository uses the AI Engineering Toolkit as its engineering source of truth.

**Before doing any non-trivial work, read [`rules/README.md`](rules/README.md) in full.** It is the master index and defines the broad-to-specific reading order, precedence rules, task router, and completion standard.

Then follow its routing instructions: load only the relevant specialist rules, inspect the actual repository and project profile, and do not assume technologies are present merely because the toolkit documents them. For non-trivial tasks, follow the requirement-grilling and approval gates, maintain the hierarchical implementation plan and progress log, and update both immediately after every atomic task.

Do not duplicate this rulebook into per-module `AGENTS.md` files. Keep repository-specific decisions in the project profile and ADRs. If the rulebook conflicts with an approved ADR or the actual repository, stop and surface the conflict rather than silently choosing.

For any meaningful user-facing change, treat usability as an engineering requirement: identify the user task, reduce cognitive load, make controls and states self-explanatory, design recovery paths, and verify responsive/accessibility behavior. Read `rules/06-product-design-and-discovery/51-ux-first-interface-design-and-usability.md` alongside the UI system and design-audit rules. Do not equate visual polish or copying a reference screenshot with good UX.

## Agentic issue-to-merge workflow

For meaningful work, follow `rules/05-delivery-documentation-and-operations/52-agentic-issue-to-merge-workflow.md`. The toolkit ships a first-party, repository-owned Claude Code skill system under `.claude/skills/`. Read `.claude/skills/README.md` for the invocation model and skill catalogue. These skills are independently authored using concepts studied from public engineering references; no third-party skill files, scripts, agents, plugins or runtimes are installed or vendored. Follow rule 53 when creating, changing, testing or retiring skills. The user has approved this v13 first-party skill batch; that approval does not authorize unrelated new skills or external side effects. Inspect tool availability before invoking external systems. One issue per worktree and PR. Never bypass branch protection or required checks. Autonomous merge is limited to explicitly pre-authorized low/medium-risk changes; high-risk changes require human approval.


For domain-backed changes, use DDD + Hexagonal Architecture + selective CQRS as complementary concerns. Read the architecture rules routed by `rules/README.md`; do not force patterns onto simple CRUD or presentation-only work.


## First-party Claude Code skills

Use `/ask-engineering` when the appropriate workflow is unclear. User-invoked orchestrators are explicit slash commands; supporting model-invoked skills provide reusable discipline. Read `.claude/skills/README.md` before changing the skill system. Use only the platform-specific skill matching the approved project profile.
