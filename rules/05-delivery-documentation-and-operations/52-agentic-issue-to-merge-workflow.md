> **Ownership note:** This document specifies a workflow, not an installed skill pack. Do not install third-party skills or assume slash commands exist. To turn any stage into a Claude Code skill, follow rule 53, write an original implementation, and obtain user approval first.

# 52 — Agentic Issue-to-Merge Engineering Workflow

## 0. Purpose and operating model

This rule defines a controlled, evidence-driven delivery pipeline for Claude Code and other capable engineering agents. The goal is not maximum autonomy. The goal is reliable autonomy earned through explicit scope, pre-approved decisions, isolated work, independent verification, risk controls, and auditable evidence.

The canonical loop is:

**Grill → Spec → Tickets → Approve → Worktree → TDD → Implement → Verify → Review → PR → Babysit CI → Risk-gated merge → Retro → Correct**

One GitHub issue maps to one isolated implementation unit and one pull request. Keep PRs small enough to review and revert. Do not combine unrelated issues into one PR. A parent initiative may contain multiple issues, but each issue must have its own scope, acceptance criteria, worktree, branch, evidence, and PR.

This workflow is intentionally tool-adaptive. Use GitHub CLI (`gh`) when available and authorized; use the project's issue tracker and Git provider otherwise. Use Claude Code skills under `.claude/skills/` when installed in the repository. Never pretend a skill, simulator, device, browser, database, or CI integration exists: inspect availability first and report gaps.

## 1. Roles and authority

| Role | Responsibility |
|---|---|
| User / product owner | Approves product intent, copy, visual direction, consequential technical choices, scope, and risk policy. |
| Orchestrator agent | Maintains specification, issue graph, approvals, plan, integration, and final accountability. |
| Implementer agent | Owns one issue in one worktree and delivers its PR. |
| Verification agent/process | Independently executes acceptance checks and gathers evidence. |
| Reviewer agent/process | Adversarially reviews the diff and surrounding system. |
| CI / repository rules | Enforces machine-checkable requirements and branch protections. |

The implementer cannot self-certify every aspect of its own work. Verification and review must be separate activities, even if they are executed by the same Claude session at different stages. If independent agents are unavailable, use a fresh review pass with a skeptical role and do not claim independent review.

The agent must never bypass repository permissions, branch protection, required approvals, signed-commit requirements, CI, or environment protection. It must not use administrator bypasses, force-push protected branches, or disable checks to make a PR merge.

## 2. Stage A — Grill requirements and establish the specification

For every meaningful feature, cross-cutting change, or ambiguous request:

1. Inspect the repository, `CLAUDE.md`, `rules/README.md`, project profile, current ADRs, issue conventions, and relevant code before asking questions already answered there.
2. Ask focused questions about user problem, actors, workflows, business rules, edge cases, non-goals, copy/content, design references, accessibility, data ownership, security, integrations, rollout, and acceptance evidence.
3. Challenge contradictions, hidden assumptions, unnecessary scope, and technically risky requests. Offer concrete options and trade-offs when the choice is genuinely open.
4. Separate facts, assumptions, proposals, and decisions. Never record an assumption as user approval.
5. Produce a spec with problem statement, desired outcomes, personas/actors, user journeys, functional requirements, non-functional requirements, UX behavior, data/contracts, security/authorization, observability, rollout, non-goals, risks, open questions, and acceptance criteria.
6. For architecture decisions with meaningful future impact, propose an ADR. Mark it proposed until approved; record accepted/rejected/superseded status accurately.
7. Ask for one consolidated approval of the spec and the decisions that require the user's authority before creating implementation tickets or coding.

Do not interrogate the user about trivial implementation details that can be safely decided from repository conventions. Do not begin coding while a blocking product or architecture decision remains unresolved.

## 3. Stage B — Convert the approved spec into GitHub issues

Create a parent tracking issue for a multi-issue feature and child issues for implementation slices. Each child issue must be independently testable and mergeable where feasible.

Every implementation issue must contain:

- concise outcome-oriented title;
- link to the approved specification and parent issue;
- user value / reason;
- explicit in-scope and out-of-scope items;
- dependencies and ordering constraints;
- affected bounded contexts, applications, packages, APIs, and data;
- approved copy, UX decisions, component references, and technical decisions relevant to that issue;
- acceptance criteria written as observable behavior (Given/When/Then where useful);
- test-first expectations and relevant regression cases;
- security, authorization, tenancy, privacy, performance, accessibility, and migration considerations;
- verification commands and runtime evidence required;
- risk classification and reason;
- rollback / recovery expectations;
- completion definition and PR evidence checklist.

Use labels for area, risk, type, and dependency only if the repository has a consistent label scheme. Link dependencies explicitly. Do not create vague tickets such as "finish backend" or "improve UI". Avoid tickets that require multiple unrelated PRs.

Use `gh issue create` only after verifying the target repository and current authentication. Never silently create duplicate issues. If GitHub CLI or permissions are unavailable, prepare issue-ready Markdown and ask the user to create/import it.

## 4. Stage C — One-time approval checkpoint

Before implementation begins, present a compact approval digest covering:

- approved spec and issue breakdown;
- product copy/content;
- UX flow, screen states, component choices, and reference direction;
- API/data contracts and consequential technical decisions;
- migration and rollout approach;
- risk classification and proposed merge policy;
- unresolved questions and explicit exclusions.

Record the user's approval and any conditions in the parent issue and each affected child issue. The approval is scoped: a material change to behavior, copy, architecture, data model, security posture, cost, or acceptance criteria requires renewed approval. Approval to implement is not approval to weaken security or bypass checks.

## 5. Stage D — Isolated issue implementation

For each issue:

1. Fetch current base branch and inspect status. Never overwrite uncommitted user changes.
2. Create a dedicated branch and Git worktree for the issue. Use a predictable naming scheme, e.g. `issue/<number>-short-description`.
3. Confirm the worktree points to the intended repository and base commit. Keep one issue per worktree and one PR per issue.
4. Read the issue, spec, project profile, ADRs, and only the specialist rules required for the touched areas.
5. Investigate existing implementation and trace affected runtime paths before editing.
6. Write or update failing tests first (TDD). Demonstrate that the test fails for the intended reason before implementing, where practical. For behavior that cannot be tested first, explain why and define an equivalent verification method.
7. Implement the smallest coherent change. Avoid opportunistic refactors and unrelated cleanup.
8. Run focused tests after each meaningful change. Update the hierarchical plan and progress log after every atomic task, including small tasks, with changed files, evidence, and next action.
9. Keep commits coherent and attributable to the issue. Do not commit secrets, local databases, generated artifacts unless required, or unrelated formatting churn.
10. Before handing off, inspect the complete diff against the base and confirm the issue acceptance criteria are addressed.

Do not run multiple implementers in overlapping worktrees against the same files without an explicit ownership plan. Parallelize only independent issues with declared file/domain ownership and integration checkpoints.

## 6. Stage E — Verification must exercise the real artifact

Verification is evidence, not a claim. Run the project's documented commands, not guessed commands. Discover scripts in package manifests and docs. Capture exact command, exit status, and relevant output.

### 6.1 Common checks

- formatting check;
- lint / static analysis;
- typecheck / compile;
- focused unit tests;
- integration and contract tests for changed boundaries;
- full relevant test suite;
- production build;
- dependency/security checks where configured;
- migration apply/rollback or forward-compatibility checks where relevant;
- `git diff --check`, changed-file review, and generated-artifact checks.

### 6.2 Runtime and UI verification

For user-facing changes, start the actual application and exercise the affected user journeys. Verify loading, empty, success, validation, error, disabled, selected, responsive, keyboard, and accessibility states as applicable. Inspect rendered screenshots at relevant viewport sizes and compare before/after when a baseline exists. Do not claim visual verification from source code or a screenshot of a mockup alone.

- Web: use the project's browser automation (prefer Playwright if configured) against the running application; capture relevant viewport screenshots and console/network failures.
- Expo: use Maestro if configured; run on an available iOS Simulator or Android Emulator/device. Record platform and OS/runtime. iOS Simulator requires a compatible macOS host; do not claim it ran on unsupported hosts. If unavailable, run available Expo/unit/build checks and clearly mark device verification as blocked/not run.
- NestJS/API: run the service and exercise affected endpoints, auth/authorization and tenant boundaries, integration tests, queue/event behavior where relevant, and database state. Verify persisted state with scoped read-only queries or test fixtures; never inspect or mutate production data without explicit authorization.

Capture before/after screenshots for visual changes when meaningful. Store evidence in the PR or CI artifacts, not only in ephemeral agent context. Redact secrets and personal data.

### 6.3 Database verification

Use isolated local/test databases and synthetic or anonymized fixtures. Verify expected writes, constraints, indexes where material, tenant isolation, rollback/recovery, and migration compatibility. Never use production credentials or perform destructive operations against shared environments. Do not fabricate database evidence when the database is unavailable.

### 6.4 Verification report

Produce a machine-readable or structured report with:

- issue and commit SHA;
- environment and runtime versions;
- checks executed, exact commands, pass/fail/blocked/not-run status;
- acceptance criteria mapped to evidence;
- screenshots, test reports, logs, and database assertions;
- known limitations and unresolved risks.

A skipped check is not a pass. A blocked check is not a pass. Do not hide flaky tests, retries, warnings, or environment limitations.

## 7. Stage F — Independent code review in parallel

Run an adversarial code review in parallel with verification when the environment supports it. The reviewer must inspect the diff and relevant surrounding code, not merely trust the implementer's summary.

Review priority:

1. security, privacy, authorization, tenant isolation, data loss, and secrets;
2. correctness, race conditions, idempotency, transactions, retries, and failure recovery;
3. architecture and bounded-context/dependency boundaries;
4. API/data compatibility and migration safety;
5. test quality and evidence;
6. performance, resource lifecycle, observability;
7. UX/accessibility and visual behavior;
8. maintainability and style.

Each finding must include file/line, severity, concrete failure scenario, why it matters, and the smallest correct fix. Classify findings as blocking, non-blocking, or informational. No blocking finding may remain unresolved at merge time. Re-review after corrections.

The reviewer must look for false-pass tests, missing negative cases, weak validation, incorrect permission mappings, tenant scope omissions, unbounded work, accidental data exposure, and tests that merely execute code without asserting behavior.

## 8. Stage G — Prepare and open the pull request

Before opening the PR, run the final local verification and produce a clean diff. The PR must include:

- issue link (`Closes #...` where appropriate);
- concise summary and rationale;
- implementation approach and notable decisions;
- acceptance criteria checklist;
- verification report and exact checks;
- before/after screenshots or recordings for UI changes;
- migration, rollout, compatibility, and rollback notes;
- known limitations and risks;
- review findings and their resolution;
- evidence links/artifacts.

Do not state that criteria are met without linked evidence. Do not add screenshots that are unrelated, misleading, or contain secrets/PII. Use `gh pr create` only after confirming repository, base branch, head branch, and authentication.

## 9. Stage H — Babysit CI and handle failures

After opening the PR:

1. Monitor all required status checks, review requests, mergeability, and branch protection state.
2. If a check fails, identify the first causal failure, reproduce locally where possible, fix the root cause, add regression coverage, push the correction, and monitor again.
3. Do not repeatedly rerun flaky checks without investigating. Record flakiness and preserve evidence.
4. Never bypass required checks, force merge, dismiss required reviews, or weaken branch protections to get a green result.
5. Stop and request human intervention for permission errors, unexpected workflow changes, suspected compromised credentials, destructive jobs, unclear CI behavior, or repeated unexplained failures.

## 10. Stage I — Risk-gated merge policy

Risk classification is based on the actual diff and blast radius, not the issue label alone. If uncertain, choose the higher risk.

### Low risk — eligible for autonomous merge only if repository policy permits

Examples: isolated copy correction, documentation-only change, small UI presentation adjustment with no behavior/data/auth change, or a narrow bug fix with strong regression coverage and no protected boundary touched.

Required: all acceptance criteria evidenced; all required CI checks green; zero blocking review findings; no unresolved review conversations; required approvals satisfied; branch up to date; no merge conflicts; rollback is straightforward; repository owner has explicitly enabled auto-merge for this class.

### Medium risk — conditional autonomous merge

Examples: isolated feature within an established bounded context, additive API behavior, non-breaking UI workflow change, or additive schema change that is backward-compatible and has verified migration behavior.

Required: all low-risk gates plus explicit pre-approved policy for the affected area, stronger integration/runtime evidence, compatibility review, and no sensitive ownership boundary. If no such policy exists, ask the user before merge.

### High risk — human approval required; no autonomous merge

Examples include:

- authentication, authorization, permissions, secrets, cryptography, tenant isolation, RLS, or security controls;
- destructive or data-transforming migrations, backfills, data deletion, schema drops/renames, or uncertain rollback;
- CI/CD pipeline, repository hooks, branch protection, release/deployment workflows, or build provenance changes;
- infrastructure, cloud permissions, production configuration, DNS, networking, or access-control changes;
- payments, billing, money movement, inventory/scarce resources, or compliance-sensitive data;
- public API or shared contract breaking changes;
- dependency/toolchain upgrades with broad impact;
- changes with uncertain blast radius, inadequate testability, or failed/ambiguous verification.

The agent must stop before merge, summarize evidence and risks, and request explicit human approval. It may prepare the PR and suggest a safe rollout, but must not merge autonomously.

### Merge mechanics

Use the repository's configured merge strategy. If GitHub auto-merge is enabled and policy gates are satisfied, the agent may enable it for eligible low/medium-risk PRs only when the project profile explicitly authorizes this behavior. Otherwise leave the PR open and report why. Never use `--admin` or equivalent bypass. Branch protection and required approvals remain authoritative.

## 11. Stage J — Retrospective and continuous correction

At the end of each issue/PR:

1. Run the project's retrospective checklist or `/retro` skill.
2. Compare planned vs actual work, verification gaps, review findings, CI failures, rework, and unexpected complexity.
3. Identify recurring mistakes and their root causes.
4. Prefer structural prevention over more prose: architecture/API change → type system → lint/static analysis → automated test → CI policy → documentation/rule update.
5. When a recurring issue can be prevented automatically, create a focused `/correct` follow-up PR that adds the guardrail and a regression test.
6. Do not change global rules based on one context-specific preference without confirming the lesson is generalizable. Do not silently modify the rulebook; propose and record material policy changes.
7. Update the parent issue and progress log with the outcome, evidence, and follow-up work.

## 12. Required artifacts and state machine

Maintain these artifacts in repository-approved locations (do not invent a new docs hierarchy if one already exists):

- approved feature spec;
- parent tracking issue and child GitHub issues;
- decision/approval record in the issue and ADR where appropriate;
- hierarchical implementation plan and atomic progress log;
- per-issue worktree and branch;
- tests and verification report;
- review findings and resolution;
- PR with acceptance evidence;
- retrospective and corrective automation follow-ups.

Allowed states:

`DISCOVERY → SPEC_DRAFT → AWAITING_APPROVAL → APPROVED → TICKETED → IMPLEMENTING → VERIFYING → REVIEWING → PR_OPEN → CI_PENDING → READY_TO_MERGE → MERGED → RETROSPECTIVE → CLOSED`

Any unresolved question, failed check, blocking finding, or high-risk change moves the work to `BLOCKED` with a named reason and next action. Never move a task forward by silently treating an unknown as success.

## 13. Commands and skill interfaces

The repository may expose Claude Code skills with these names:

| Skill | Contract |
|---|---|
| `/grill-with-docs` | Inspect context, interrogate requirements, create/update approved spec draft. |
| `/to-spec` | Convert clarified requirements into a complete specification and decision list. |
| `/to-tickets` | Decompose approved spec into one-PR-sized GitHub issues. |
| `/implement` | Implement exactly one issue in its own worktree. |
| `/tdd` | Write meaningful failing tests first, then implement and prove the test. |
| `/verify` | Execute checks and runtime flows; produce evidence report. |
| `/code-review` | Adversarially review a diff independently. |
| `/full-stop` | Run final pre-PR audit and ensure the issue is complete. |
| `/file-pr` | Open an evidence-complete PR linked to the issue. |
| `/babysit-pr` | Monitor CI/reviews and resolve failures without bypassing controls. |
| `/retro` | Review delivery outcomes and identify durable lessons. |
| `/correct` | Turn an accepted recurring failure into automated prevention. |

These names are interfaces, not proof that a skill exists. The project must include the corresponding `.claude/skills/<name>/SKILL.md` or explicitly document an alternative. If a skill is missing, follow this rule manually and report the missing automation.

## Red Flags & Anti-Patterns

| Do not do this | Why it is wrong | Correct alternative |
|---|---|---|
| Start coding before the spec and decisions are approved | Scope churn and hidden assumptions produce rework and unreviewable diffs. | Grill, document, decompose, and obtain one consolidated approval first. |
| Put several unrelated issues into one PR | Review, rollback, and ownership become ambiguous. | One issue per worktree and PR; use a parent issue for the initiative. |
| Claim tests passed without executing them | Agent confidence is not evidence. | Record exact commands, exit codes, runtime, and artifacts. |
| Verify UI from code or mockups only | Source code cannot prove the rendered interaction works. | Launch the actual app, exercise flows, inspect screenshots and runtime errors. |
| Let implementer approve its own work without a skeptical pass | Self-review misses assumptions and confirmation bias. | Run an independent adversarial review alongside verification. |
| Auto-merge based only on green CI | CI cannot assess every business, UX, security, or operational risk. | Apply explicit risk classification, evidence, review, approvals, and repository protections. |
| Bypass branch protection, hooks, or required CI | This destroys the safety mechanism the workflow depends on. | Stop, report the blocker, and request authorized human action. |
| Treat migrations, CI, hooks, auth, or security changes as routine | Their blast radius and recovery cost are high. | Escalate as high risk; require explicit human approval. |
| Spawn overlapping agents without file ownership | Conflicts and integration defects become likely. | Parallelize only independent slices with explicit ownership. |
| Add a new rule for every mistake | Rulebooks become noisy and agents stop following them. | Fix the architecture or add a type, test, lint rule, or CI guard first. |
| Mark a blocked or skipped check as passed | This creates false assurance and invalid merge evidence. | Use explicit `BLOCKED` / `NOT RUN` statuses and keep the PR unmerged. |

## 15. Completion criteria

An issue is complete only when its acceptance criteria are evidenced, implementation is isolated and scoped, TDD or an explained equivalent is complete, relevant checks and runtime verification pass, independent review has zero blocking findings, the PR contains evidence, CI and repository gates are satisfied, merge policy is respected, and retrospective outcomes are recorded. If any required item is blocked, the issue is not complete.
