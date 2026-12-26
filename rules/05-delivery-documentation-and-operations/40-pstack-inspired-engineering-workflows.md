# 40 — Pstack-Inspired Engineering Workflows (Vendor-Neutral)

## 0. Purpose

This document adapts selected engineering practices from Cursor's public Pstack collection into this repository's own root `rules/` system. It does not require installing Pstack, Cursor plugins, third-party skills, or nested `AGENTS.md` files.

Source reviewed: https://github.com/cursor/plugins/tree/main/pstack/skills and the Pstack README. The source is a collection of playbooks, skills, and short engineering principles. This rulebook adopts the underlying methods, not its proprietary command names, model routing, subagent types, or plugin-specific implementation.

The goal is to turn useful agent behavior into repeatable workflows that work with Claude Code, Cursor, Codex, Copilot, and other agents.

## 1. Selected practices worth adopting

| Pstack concept | Decision | Where this rulebook applies it |
|---|---|---|
| Main task router / mode | Adopt the idea, not the command | `README.md` and `../00-governance-and-agent-control/32-ai-agent-execution-protocol.md` |
| Investigation (`how` / `why`) | Adopt | `16-bug-fixing-and-debugging.md`, `../01-architecture-and-domain-modeling/01-repository-architecture.md`, ADR workflow |
| Architect before crossing boundaries | Adopt | `../01-architecture-and-domain-modeling/01-repository-architecture.md`, `15-feature-development-process.md` |
| TDD | Adopt with risk-based scope | `../04-quality-testing-and-verification/39-testing-coverage-and-quality.md`, `../04-quality-testing-and-verification/11-testing-vitest.md` |
| Adversarial review / interrogate | Adopt | `../04-quality-testing-and-verification/34-anti-slop-code-audit.md`, `../04-quality-testing-and-verification/33-code-review-checklist.md` |
| Unslop / subtraction | Adopt | `../04-quality-testing-and-verification/34-anti-slop-code-audit.md` |
| Correct recurring agent mistakes | Strongly adopt | Section 5 of this document |
| Prototype competing designs | Adopt selectively | `../06-product-design-and-discovery/35-anti-slop-design-audit.md`, Section 4 |
| Sequence verifiable units | Adopt | `../00-governance-and-agent-control/32-ai-agent-execution-protocol.md`, `../04-quality-testing-and-verification/13-ci-cd-and-quality-gates.md` |
| Prove it works on the real artifact | Strongly adopt | `../04-quality-testing-and-verification/18-definition-of-done.md`, both anti-slop audits |
| Explain measured numbers | Adopt | `../03-security-performance-and-lifecycle/19-performance-and-scalability.md`, `../04-quality-testing-and-verification/39-testing-coverage-and-quality.md` |
| Build a reusable lever (script/check/generator) | Strongly adopt | `../04-quality-testing-and-verification/13-ci-cd-and-quality-gates.md`, Section 6 |
| Reflect durable lessons into rules | Adopt with approval | Section 5 |
| Multi-agent arena/swarm | Optional, conditional | Section 7 |
| Autonomous overnight execution / automatic merge | Do not make default | Section 8 |

## 2. Investigation before implementation

When asked to change a subsystem the agent does not understand:

1. State the question being answered and the scope.
2. Inspect the repository structure, package manifests, relevant source, tests, configuration, and ADRs.
3. Trace the runtime path from entry point through validation, domain logic, persistence, and external effects.
4. Explain what the system currently does (the *how*) separately from why it was designed that way (the *why*).
5. Cite concrete files, symbols, tests, migrations, commits, or documentation as evidence where available.
6. Separate observed facts, reasonable inferences, and unknowns.
7. Do not invent historical rationale from current code. If the record does not explain a decision, say so.
8. Do not begin implementation until the relevant invariants and ownership boundaries are understood.

For a narrow function, use a narrow investigation. For a cross-cutting subsystem, split exploration into distinct areas and synthesize the findings before changing code. Do not spawn agents merely to appear thorough.

## 3. Architect at boundaries

Before creating or changing a public function, module, package, API, event, message, database boundary, or shared component:

- identify the caller and expected usage;
- settle input/output types and failure semantics;
- identify the owner of state and policy;
- identify dependency direction;
- define what must remain invariant;
- check whether an existing abstraction already solves the problem;
- compare alternatives only when more than one is genuinely viable;
- choose the smallest coherent design that meets current requirements.

Do not create a design document for a trivial local change. Do not start coding a cross-boundary change while the contract is still ambiguous.

## 4. Exhaust the design space when the choice is genuinely open

When a novel interaction, architecture boundary, or product behavior has multiple credible solutions and the choice cannot be settled by repository precedent or a clear constraint:

1. Produce two or three materially different options (not cosmetic variations).
2. State the trade-offs, user impact, complexity, operational cost, and migration cost.
3. Build small prototypes or sketches if behavior or visual feel is hard to judge from prose.
4. Compare them against explicit criteria.
5. Recommend one option and explain why.
6. Preserve the user's authority over product preference and irreversible decisions.

Do not prototype when the existing pattern is established, a bug has a clear target, or constraints leave only one viable approach. Exploration is not an excuse to delay a straightforward fix.

## 5. Adversarial review and continuous correction

After implementation, run a separate skeptical review. The reviewer should try to disprove the implementation, not praise it.

Review questions:
- What assumption could be false?
- What input, state, race, retry, or failure path was missed?
- Can a user cross a tenant or authorization boundary?
- Can a duplicate request or message create duplicate effects?
- Can the transaction partially commit?
- Does the test still pass if the behavior is broken?
- Did the change add unnecessary abstractions, dependencies, comments, or configuration?
- Does the rendered UI actually work at supported sizes and input methods?

Keep only findings supported by evidence. Each accepted finding must include location, failure mode, severity, and smallest correct correction.

### Correct recurring agent mistakes at the highest effective level

When the user or reviewer identifies a recurring mistake:

1. Record the concrete mistake and evidence.
2. Ask whether the problem can be eliminated by architecture or API design.
3. If not, determine whether types, lint, static analysis, a test, a runtime assertion, or CI can prevent it.
4. Add or improve the automated enforcement first where practical.
5. Update the relevant rule only for the judgment or context that automation cannot express.
6. Add a regression test for the original failure when appropriate.
7. Prove the new check catches the known bad example and accepts the correct implementation.

Do not respond to every mistake by adding another paragraph to the rulebook. Text is the weakest enforcement mechanism. Prefer, in order: remove the bad path structurally; make it unrepresentable in types; enforce it with tooling; prove it with tests; document the remaining judgment.

Maintain a compact rule-to-enforcement map in the project profile or quality-gates document:

| Rule | Enforcement | Evidence | Owner |
|---|---|---|---|
| Example: no unsafe type escape | TypeScript + ESLint | CI lint output | Platform |
| Example: tenant isolation | Integration tests + RLS | Cross-tenant test | Backend |
| Example: no nested cards | Design audit / visual review | Screenshot review | Product UI |

## 6. Build the lever, not just the one-off result

For repeated or error-prone work, ask whether a small reusable tool would make the operation safer:
- codemod for mechanical migration;
- script for repository-wide checks;
- generator for consistent scaffolding;
- architecture test for dependency boundaries;
- coverage gate for test quality;
- visual regression harness for stable UI states;
- fixture builder for realistic test data;
- CI job that reproduces local verification.

A tool is justified when it is cheaper to build and maintain than repeated manual work and has a clear owner. Do not create a framework for a one-time task.

Any generated output must be deterministic, reviewable, and reproducible. Document how to run it and how to detect stale output.

## 7. Parallel work without losing ownership

Use parallel agents only when work can be divided into genuinely independent slices with explicit boundaries.

Before delegating:
- define one owner for each file or subsystem;
- provide the same relevant root rules and project profile;
- state the expected output and verification command;
- prohibit overlapping edits unless coordination is explicit;
- require each worker to report changed files, tests run, and unresolved risks.

The main agent remains responsible for integration, conflict resolution, full verification, and final audit. Delegation does not transfer accountability.

Use independent reviewers for adversarial review where available. Do not ask multiple agents to make overlapping edits to the same files and then blindly merge their output.

## 8. Long-running and autonomous work safety

Long-running execution is not permission to lower standards.

- Break work into small, verifiable units.
- Verify each unit before building on it.
- Keep a durable task log with completed, pending, blocked, and unverified items.
- Stop on destructive, irreversible, security-sensitive, production, or externally visible actions that require user approval.
- Never merge, deploy, publish, delete data, or change production infrastructure without the required authorization.
- Do not claim success based on a plan, generated report, or agent self-assessment.
- Before pausing, leave the repository in a coherent state and document exact continuation steps.

## 9. TDD and verification loop

For a reproducible bug with a cheap test path:

1. Reproduce the bug.
2. Write a failing test that captures the observed defect.
3. Confirm the test fails for the expected reason.
4. Make the smallest root-cause fix.
5. Confirm the test passes.
6. Run related regression tests.
7. Run the full relevant quality gates.
8. Review the diff for unrelated changes and AI slop.

For features, write tests before or alongside implementation when the behavior can be specified. Do not force test-first sequencing where discovery or UI prototyping is necessary; still define expected behavior before declaring completion.

## 10. Principles to keep visible

- Delete before adding.
- Prefer the smallest complete solution, not the smallest patch that leaves the root cause.
- Get core data structures and domain types right before writing branching logic.
- Model domain invariants explicitly instead of scattering conditionals.
- Parse and validate untrusted data at system boundaries.
- Keep internal code strongly typed and avoid redundant validation.
- Make operations idempotent when retries or duplicate delivery are possible.
- Remove legacy APIs after callers have migrated; do not preserve compatibility forever without a real requirement.
- Avoid shared mutable state; serialization is a last resort when one writer is a genuine invariant.
- Measure before optimizing and explain what the measurement actually proves.
- Verify the real artifact, not a proxy.
- Prefer deletion and clarity over abstraction and line count.
- Encode recurring lessons in structure and tooling.

## 11. Red Flags & Anti-Patterns

| Red flag | Why it is wrong | Correct alternative |
|---|---|---|
| Start coding before understanding the call path | Creates local fixes that violate upstream/downstream contracts | Trace the runtime flow and invariants first |
| Treat current code as proof of original design intent | Existing code may be accidental or legacy | Inspect ADRs, history, tests, and operational evidence |
| Prototype three options for a trivial task | Adds process without reducing uncertainty | Use the established pattern and implement directly |
| Skip alternatives for a genuinely novel interaction | Commits to a weak design without comparison | Compare materially different prototypes |
| Parallelize tightly coupled work | Creates merge conflicts and inconsistent assumptions | Split by stable ownership boundaries |
| Reviewer merely repeats implementation summary | Does not challenge correctness | Ask the reviewer to find concrete failure cases |
| Add another prose rule for a mechanically preventable error | The agent can ignore prose next time | Add architecture, type, lint, test, or CI enforcement |
| Build a generator for a one-off | Creates permanent maintenance burden | Perform the small one-off directly |
| Treat green compilation as proof | Runtime and behavioral failures remain | Run tests and inspect the actual artifact |
| Claim measured improvement without baseline | The number may be noise or measure the wrong thing | Explain baseline, method, repetitions, and limiter |
| Leave a migration half-finished with compatibility shims | Creates multiple supported paths and permanent complexity | Migrate callers and remove obsolete paths in a verified sequence |
| Let autonomous execution merge or deploy by default | Removes human control over consequential actions | Require explicit authorization at irreversible boundaries |

## 12. Definition of done

A workflow inspired by these practices is complete only when:
- the task was correctly classified;
- relevant repository context and contracts were investigated;
- architecture decisions were made at the right boundaries;
- the implementation is proportionate and understandable;
- adversarial review was performed for non-trivial changes;
- tests assert behavior and critical edge cases;
- automated gates were run and results are truthful;
- the actual UI/runtime artifact was inspected where relevant;
- recurring mistakes were routed to the strongest practical enforcement layer;
- no third-party skill installation or nested instruction files were required.

## Red Flags & Anti-Patterns

The following failures are especially relevant to this document's subject: **pstack inspired engineering workflows**. Apply these checks alongside the detailed rules above.

| What not to do | Why it is wrong | Correct alternative |
|---|---|---|
| Bypass the documented contract or boundary | The rule exists to protect a concrete correctness, security, maintainability, or operational property; bypassing it reintroduces that failure mode. | Follow the documented contract. If it does not fit, identify the conflict, document evidence, and propose a narrowly scoped change to the rule. |
| Copy an example without checking the current project context | Examples can be version-specific or depend on assumptions that do not hold in this repository. | Inspect the project profile, current implementation, dependency versions, and relevant tests before adapting an example. |
| Silence a warning or failure without fixing its cause | Suppression hides evidence and makes future regressions harder to diagnose. | Fix the root cause; if suppression is unavoidable, keep it narrow, explain it, and obtain the required review. |
| Add abstraction, configuration, or tooling without a demonstrated need | Unnecessary machinery increases cognitive load and creates additional failure modes. | Prefer the smallest design that satisfies current requirements; introduce reusable machinery only when a real repeated need is demonstrated. |
| Verify only the happy path | Boundary, failure, permission, lifecycle, and recovery defects remain undetected. | Test the relevant success, invalid, denied, empty, partial, failure, retry, and recovery cases for the change. |
| Claim compliance without evidence | A written rule or agent assertion does not prove the implementation follows it. | Provide concrete code inspection, test output, runtime evidence, or review findings appropriate to the claim. |


## 9. End-to-end issue-to-merge workflow

For the complete governed delivery pipeline—from requirement grilling and approved specification through GitHub issues, isolated worktrees, TDD, real-artifact verification, adversarial review, evidence-complete PRs, risk-gated merge, and retrospective—follow [`52-agentic-issue-to-merge-workflow.md`](52-agentic-issue-to-merge-workflow.md). Rule 52 is the operational source of truth; this document explains the engineering principles behind it.
