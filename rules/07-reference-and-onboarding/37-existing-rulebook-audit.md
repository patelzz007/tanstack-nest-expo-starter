# 37 — Existing Rulebook Audit & Adoption Notes

## Scope reviewed

This audit reviewed the 34 Markdown files supplied in the uploaded `rules/` archive, including their headings, cross-references, representative implementation guidance, workflow requirements, and repeated repository-specific assumptions. The original 33 files are retained in this package; selected files were updated and the new audit standards were added.

This is a document-level consistency and portability review, not a claim that every technical prescription has been verified against the current versions of every library. Version-sensitive API details still require verification against the project's installed versions and official documentation.

## Overall assessment

The existing rulebook has strong foundations:
- clear TypeScript constraints;
- substantial NestJS, Next.js, Expo, Zod, database, security, DDD, CQRS, and messaging coverage;
- strong emphasis on root-cause debugging;
- useful worked examples and decision trees;
- attention to tenant isolation, concurrency, idempotency, and operational behavior;
- a defined agent execution protocol and completion discipline.

The largest gap was not a lack of general engineering principles. It was the absence of a sufficiently detailed, independent standard for judging whether generated code and rendered UI are actually good.

The most important additions are:
- `../04-quality-testing-and-verification/34-anti-slop-code-audit.md`;
- `../06-product-design-and-discovery/35-anti-slop-design-audit.md`;
- `../00-governance-and-agent-control/36-rulebook-portability-and-project-profiles.md`;
- `README.md` as the single rulebook index and router.

## Findings and changes

### 1. No dedicated anti-slop audit standard

The existing `../04-quality-testing-and-verification/25-anti-pattern-catalog.md` is useful as a quick reference, but it is not a complete audit workflow. It does not provide a sufficiently rigorous evidence format, severity model, audit modes, or independent code-quality review protocol.

Change: added `../04-quality-testing-and-verification/34-anti-slop-code-audit.md` with evidence requirements, severity, code-quality dimensions, AI-specific patterns, architecture proportionality, refactoring discipline, report template, and exit criteria.

### 2. UI rules focused more on system construction than design critique

`../02-platforms-and-technical-stack/07-ui-system.md` already contains useful component, token, typography, spacing, accessibility, responsive, and interaction guidance. However, component standards alone cannot detect a generic dashboard, poor information architecture, arbitrary card layouts, weak data density, meaningless charts, or a visually polished but unusable workflow.

Change: added `../06-product-design-and-discovery/35-anti-slop-design-audit.md`, requiring rendered UI inspection, viewport/state coverage, evidence-backed findings, a scoring rubric, and explicit red flags.

### 3. Agent workflow assumed skills and AGENTS.md

`../00-governance-and-agent-control/32-ai-agent-execution-protocol.md` previously referred to a repository-local `skills/` directory and treated `AGENTS.md` as the router. Several other files also referred to `AGENTS.md`.

This does not match the requested operating model: the user wants authored Markdown standards in root `rules/`, no third-party skill installation, and no instruction files scattered through apps or modules.

Change: `rules/README.md` is now the canonical router. `32`, `14`, `17`, and `18` were updated to reference the root rulebook. A single root-level bootstrap adapter remains optional only if a specific agent product requires one; nested instruction files are explicitly discouraged.

### 4. Repository-specific assumptions reduce reuse

The original documents contain assumptions such as:
- pnpm and Turborepo;
- specific `apps/*` and `packages/*` paths;
- Prisma as the ORM;
- TanStack libraries;
- Vitest with a Jest/Expo exception;
- mandatory soft deletion;
- audit logging for every state-changing call;
- specific test placement and package names.

These may be valid decisions in the original monorepo, but they are not universal rules for a Next.js-only boilerplate and an Expo-only boilerplate.

Change: added `../00-governance-and-agent-control/36-rulebook-portability-and-project-profiles.md`. It separates universal rules, technology-specific rules, and repository-specific configuration. The rulebook now requires exact commands and paths to be verified from the current repository.

Important: this does not automatically repeal valid project-specific policies. If soft deletion or audit logging is deliberately mandatory in a particular product, retain that requirement in the relevant project profile/ADR. The point is to avoid presenting it as universally correct for every repository and every data category.

### 5. Contradictory `never` guidance

The supplied `../00-governance-and-agent-control/00-non-negotiables.md` included a section titled "The one sanctioned use of `never`", while the user's stated TypeScript policy prohibits explicit `never` and `z.never()`.

Change: updated that section to prohibit explicit source-level `never` and `z.never()` usage under this rulebook. Compiler inference is distinguished from deliberately writing the type. This is a strict project policy, not a claim that TypeScript itself does not use `never`.

### 6. Completion commands were too repository-specific

Several documents referenced `pnpm run lint` and `pnpm run test`, and one referenced `pnpm ci:local`. These are appropriate only when the scripts exist in the repository.

Change: the completion gate now requires the commands defined by the actual repository profile and CI. The original user's monorepo can still set the exact three commands as mandatory in its project profile. The standalone web and mobile repositories can define their own verified scripts.

### 7. Existing content is broad and sometimes repetitive

The existing rulebook repeats some requirements across:
- `00`, `18`, `25`, and `33` for code hygiene and completion;
- `07`, `03`, `04`, and `18` for UI/accessibility/responsive behavior;
- `15`, `16`, `17`, and `32` for agent workflow;
- `29` and `30` for DDD/CQRS boundaries.

This is not automatically harmful: a short reminder in a checklist can be useful. The problem occurs when full explanations diverge.

Change: the new audit documents are canonical deep standards. Existing documents link to them rather than attempting to duplicate their full workflow. Future edits should preserve one canonical explanation and use concise cross-references elsewhere.

## What was intentionally preserved

- The original numbered rule documents and their overall subject boundaries.
- The user's strict TypeScript philosophy.
- The emphasis on genericity without speculative abstractions.
- Root-cause-first debugging.
- DDD and CQRS as deliberate architectural tools, not mandatory ceremony.
- Security, tenant isolation, idempotency, and concurrency as first-class concerns.
- The existing technology-specific guidance pending project/version verification.

## Adoption order

1. Review `README.md` and `../00-governance-and-agent-control/36-rulebook-portability-and-project-profiles.md`.
2. Confirm the user's non-negotiable TypeScript policy in `00`.
3. Fill out a project profile for each repository.
4. Adopt `34` for code reviews and refactoring.
5. Adopt `35` for every meaningful UI change.
6. Wire enforceable rules into lint, type checks, tests, CI, and visual regression.
7. Resolve remaining project-specific assumptions in the original technology documents as each repository adopts the toolkit.

## Remaining work before calling this fully battle-tested

This package is a curated rulebook, not a preconfigured enforcement tool. The following still require implementation per repository:
- lint rules for prohibited TypeScript constructs;
- architecture dependency checks;
- test and CI command wiring;
- database and messaging integration test infrastructure;
- visual screenshot capture and regression workflow;
- accessibility automation plus manual keyboard review;
- project-specific design tokens and reference screenshots;
- version-specific verification of framework guidance.

Do not claim these controls exist until they are configured and demonstrated in CI or documented review procedures.


## External documentation references

A few original technology documents refer to supporting repository documentation not included in the supplied ZIP (for example a context-map or glossary document). Those references were not fabricated or replaced. When adopting the rulebook, verify whether the referenced document exists in the target repository; either keep the valid external path or update the reference to the target repository's canonical document.

## Red Flags & Anti-Patterns

The following failures are especially relevant to this document's subject: **existing rulebook audit**. Apply these checks alongside the detailed rules above.

| What not to do | Why it is wrong | Correct alternative |
|---|---|---|
| Bypass the documented contract or boundary | The rule exists to protect a concrete correctness, security, maintainability, or operational property; bypassing it reintroduces that failure mode. | Follow the documented contract. If it does not fit, identify the conflict, document evidence, and propose a narrowly scoped change to the rule. |
| Copy an example without checking the current project context | Examples can be version-specific or depend on assumptions that do not hold in this repository. | Inspect the project profile, current implementation, dependency versions, and relevant tests before adapting an example. |
| Silence a warning or failure without fixing its cause | Suppression hides evidence and makes future regressions harder to diagnose. | Fix the root cause; if suppression is unavoidable, keep it narrow, explain it, and obtain the required review. |
| Add abstraction, configuration, or tooling without a demonstrated need | Unnecessary machinery increases cognitive load and creates additional failure modes. | Prefer the smallest design that satisfies current requirements; introduce reusable machinery only when a real repeated need is demonstrated. |
| Verify only the happy path | Boundary, failure, permission, lifecycle, and recovery defects remain undetected. | Test the relevant success, invalid, denied, empty, partial, failure, retry, and recovery cases for the change. |
| Claim compliance without evidence | A written rule or agent assertion does not prove the implementation follows it. | Provide concrete code inspection, test output, runtime evidence, or review findings appropriate to the claim. |
