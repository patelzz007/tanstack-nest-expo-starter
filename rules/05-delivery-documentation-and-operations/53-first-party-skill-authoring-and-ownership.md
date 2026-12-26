# First-Party Skill Authoring and Ownership

## Purpose

This repository owns its agent workflows. Claude must help design and author skills from first principles instead of installing, copying, vendoring, or depending on third-party skill packages.

## Non-negotiable ownership policy

- Do not install third-party skills, skill packs, marketplace bundles, or copy another author's `SKILL.md` into this repository.
- Do not add a dependency on a third-party skill repository or runtime to make a workflow function.
- Public workflows, posts, repositories, and examples may be studied as references. Extract principles; independently design the implementation.
- Every skill's instructions, scripts, templates, fixtures, tests, and documentation must be readable and maintained in this repository.
- Do not create or modify an executable skill until the user approves its purpose, trigger, boundaries, permissions, and acceptance criteria. The user may explicitly authorize a batch of skills in one approval. The user explicitly approved the v13 first-party skill batch in this conversation; this approval covers the skills listed in `.claude/skills/README.md` and their project-specific variants, not unrelated future additions.
- A workflow specification is not an executable skill. Keep design specifications separate from executable Claude Code skill files. This toolkit may and should ship original executable first-party skills after the user approves their specification and implementation batch.
- Never imply that a skill exists or ran unless its files are present and the invocation was actually performed.

## Skill development lifecycle

1. **Discover** — inspect repository conventions, Claude Code capabilities, existing instructions, scripts, CI, permissions, and tool availability. Identify overlap before proposing a skill.
2. **Specify** — define the problem, target user, invocation/trigger, inputs, outputs, preconditions, allowed actions, prohibited actions, failure modes, approval gates, evidence, and measurable acceptance criteria.
3. **Challenge** — ask whether a skill is necessary, whether a simpler rule/script/CI check is better, and whether the proposed automation increases risk or complexity.
4. **Approve** — present the skill specification and proposed file tree. Do not create executable skill files before approval.
5. **Author** — write the skill and supporting assets locally. Prefer small, composable skills with one responsibility. Avoid hidden magic and unnecessary dependencies.
6. **Test** — test positive, negative, ambiguous, missing-tool, permission-denied, interrupted, and unsafe scenarios. Use a disposable fixture repository where possible.
7. **Review** — run a separate adversarial review. Verify every command, path, argument, and claimed Claude Code behavior against installed documentation or observed capability.
8. **Document** — document invocation, expected inputs, outputs, side effects, permissions, recovery, and limitations.
9. **Approve release** — summarize changes and evidence. The user retains authority over enabling, distributing, and changing skills.
10. **Maintain** — version changes, keep changelogs where useful, and retire obsolete skills without leaving stale references.

## Recommended repository layout

Use the repository's established convention. This toolkit's approved Claude Code layout is:

```text
.claude/
  skills/
    skill-name/
      SKILL.md
      scripts/       # only when deterministic automation is justified
      templates/     # reusable authored templates
      references/    # focused supporting material
      tests/         # fixtures or tests where practical
```

Keep `SKILL.md` focused on when and how the skill should be used. Put deterministic operations in scripts; keep policy and reasoning in readable Markdown. Do not create scripts merely to wrap a single obvious command.

## Skill specification template

Every proposed skill must define:

- Name and one-sentence purpose.
- Trigger / invocation and when not to use it.
- Required context and inputs.
- Preconditions and capability detection.
- Exact workflow, including decision points.
- Files and external systems it may read or change.
- Permissions and human approval requirements.
- Safety constraints and forbidden shortcuts.
- Outputs and evidence format.
- Failure handling, interruption and recovery.
- Acceptance tests, including negative tests.
- Dependencies and maintenance owner (repository-owned).

## Implementation quality requirements

- Prefer deterministic scripts for repeatable checks; do not ask an LLM to guess machine-verifiable facts.
- Make operations idempotent where possible. Use dry-run/preview for destructive or broad changes.
- Validate repository identity, branch, worktree, dirty state, and target environment before mutations.
- Never expose secrets in logs, screenshots, issue comments, or PR artifacts.
- Fail closed when permissions, risk classification, verification evidence, or target identity is uncertain.
- Make external side effects explicit. Require approval for destructive actions, production access, schema/data migrations, permission changes, or policy changes.
- Never bypass branch protection, CI, required reviews, signed commits, or environment protections.
- A green CI run is necessary where configured, but is not sufficient by itself to authorize a merge.

## Red Flags & Anti-Patterns

- **Installing a popular skill pack because it is popular:** popularity does not establish suitability, security, or fit. Study its public ideas and independently author the needed behavior.
- **Copying another author's skill verbatim:** this creates opaque ownership and licensing/provenance risk. Write an original implementation and record inspiration where useful.
- **Shipping executable skills before the user approves them:** this removes the user's control. Ship specifications and ask for approval first.
- **One giant skill that does everything:** it is hard to test and reason about. Split by responsibility and define explicit handoffs.
- **LLM-only verification:** an agent's assertion is not evidence. Use tests, scripts, runtime checks, screenshots, CI, and database assertions as appropriate.
- **Silent side effects:** hidden GitHub, database, deployment, or permission changes are unacceptable. Preview and disclose them, and obtain required approval.
- **Assuming tools exist:** detect tools and versions. Mark unavailable verification as blocked, never passed.
