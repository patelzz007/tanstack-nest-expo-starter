# First-party Claude Code skills

These skills are original, repository-owned implementations. They are conceptually informed by engineering practices observed in Matt Pocock's public skills and Lauren Tan (@poteto)'s pstack work. No third-party skill files, scripts, agents, plugins or runtimes are vendored.

## Invocation model

- **User-invoked orchestrators** use `disable-model-invocation: true`; invoke them explicitly as slash commands.
- **Model-invoked disciplines** use `user-invocable: false`; Claude may select them when relevant.
- A user-invoked orchestrator may compose model-invoked disciplines, but must not chain into another user-invoked orchestrator.
- Skills do not grant permissions or bypass approval, Git, CI, repository or security controls.

## Workflow

`Route → Reconnaissance → Grill → Spec → Tickets → Implement (TDD) → Verify → Independent review → Full stop → PR → Monitor → Retro → Durable correction`

Use only the steps appropriate to the request. Small changes do not require a heavyweight ceremony; risk and ambiguity determine depth.

## User-invoked skills

- `/ask-engineering` — Route a request to the smallest appropriate first-party engineering workflow.
- `/grill-with-docs` — Interrogate requirements against the existing codebase, glossary, documentation and ADRs before work begins.
- `/to-spec` — Turn approved discovery into a testable engineering specification and phased implementation plan.
- `/to-tickets` — Decompose an approved specification into independently verifiable, dependency-aware issues.
- `/implement` — Implement one approved issue in a controlled, isolated change with atomic progress tracking.
- `/triage` — Classify incoming work and move it through an explicit, evidence-based triage state machine.
- `/improve-codebase-architecture` — Survey a codebase for evidence-backed opportunities to improve module boundaries and reduce complexity.
- `/full-stop` — Run the final adversarial pre-PR gate and stop when any required evidence is missing.
- `/file-pr` — Create an evidence-complete pull request for the current approved change.
- `/babysit-pr` — Monitor an existing pull request, diagnose failed checks and make only authorized corrections.
- `/retro` — Run a blameless, evidence-based retrospective and identify durable process or codebase improvements.
- `/verification-map` — Create or refresh a repository-specific map of user-visible features and their verification paths.
- `/maintain-verification-map` — Revalidate the existing feature verification map and report drift or proven defects.
- `/review-panel` — Run a structured independent review using multiple engineering lenses without assuming multi-agent tools exist.

## Model-invoked skills

- `tdd` — Apply disciplined red-green-refactor testing to one behavior or vertical slice.
- `verify` — Verify changed behavior through the strongest available deterministic and runtime evidence.
- `code-review` — Review a change independently for correctness, security, maintainability and regression risk.
- `diagnosing-bugs` — Diagnose a defect through reproducible evidence and root-cause analysis before changing code.
- `architect` — Evaluate design options and protect module depth, boundaries and dependency direction.
- `interrogate` — Ask the highest-value unanswered questions before committing to an ambiguous decision.
- `unslop` — Remove unnecessary complexity, duplication and generic AI-generated patterns without changing behavior.
- `show-me-your-work` — Produce traceable evidence for claims, verification and implementation decisions.
- `technical-writing` — Write concise, accurate engineering documentation that matches the implementation.
- `reflect` — Review the completed work for lessons, residual risks and improvements to future execution.
- `how-why` — Explain a technical choice through its purpose, constraints, trade-offs and alternatives.
- `skill-authoring` — Design, implement and test repository-owned Claude Code skills under the first-party ownership policy.
- `reconnaissance` — Map an unfamiliar codebase and gather evidence before planning or editing.
- `benchmark-checklist` — Design and evaluate performance benchmarks without speculative optimization or misleading measurements.

## Platform-specific model-invoked skills

- `nestjs-architecture`
- `nextjs-architecture`
- `expo-architecture`
- `tanstack-start-architecture`
- `waku-architecture`
- `solidjs-architecture`

Only load the platform specialist matching the approved project profile.

## Principles represented

- Small, composable skills with clear invocation boundaries.
- Requirement grilling, shared domain language, glossary/ADR upkeep and specification-to-ticket flow.
- Reconnaissance before action; design for module depth and clear dependency boundaries.
- TDD, root-cause debugging, verification, independent review and auditable evidence.
- Architecture improvement and performance optimization based on measured evidence, not automatic rewrites.
- Anti-slop, technical writing, reflection and durable improvements in code, types, tests, static analysis and CI.
- DDD + Hexagonal Architecture + selective CQRS, tenancy isolation and security constraints from the project rulebook.

## Ownership

See `SKILL-RESEARCH-AND-PROVENANCE.md` and rule 53. All executable skills are independently authored and maintained here. Never install, vendor, copy or auto-sync third-party skill packs.
