# 36 — Rulebook Portability & Project Profiles

## Purpose

This rulebook is intended to be reused across multiple repositories: a Turborepo monorepo, a Next.js frontend boilerplate, and an Expo boilerplate. The universal engineering principles should remain consistent, while technology-specific and repository-specific requirements must only apply where they are true.

A reusable rulebook must not pretend every repository has the same folders, package manager, ORM, test runner, CI scripts, or application architecture.

## Three layers of applicability

### Layer 1 — Universal rules

Apply to every repository unless a documented exception is approved:

- Root-cause-first debugging.
- Explicit ownership and boundaries.
- No speculative abstractions.
- Clear naming and readable code.
- Secure handling of untrusted input.
- Meaningful tests for changed behavior.
- No hidden shortcuts or false completion claims.
- Evidence-backed code review.
- Honest reporting of verification.
- Accessibility and usability for user-facing interfaces.

### Layer 2 — Technology rules

Apply only when the repository actually uses the technology:

| Rule document | Apply when |
|---|---|
| `../02-platforms-and-technical-stack/02-backend-nestjs.md` | NestJS exists in the repository |
| `../02-platforms-and-technical-stack/03-web-nextjs.md` | Next.js exists in the repository |
| `../02-platforms-and-technical-stack/04-mobile-expo.md` | Expo / React Native exists in the repository |
| `../02-platforms-and-technical-stack/06-tanstack-state-forms-tables.md` | The relevant TanStack libraries are used |
| `../02-platforms-and-technical-stack/08-database-prisma.md` | Prisma is the selected ORM |
| `../02-platforms-and-technical-stack/09-messaging-and-jobs.md` | A queue, broker, or background worker is present |
| `../02-platforms-and-technical-stack/20-object-storage.md` | Object storage is used |
| `../01-architecture-and-domain-modeling/29-domain-driven-design.md` | The domain complexity warrants DDD patterns |
| `../01-architecture-and-domain-modeling/30-cqrs.md` | Separate command/query models are deliberately used |
| `../01-architecture-and-domain-modeling/31-multi-tenancy-and-tenant-isolation.md` | The product has tenant isolation requirements |

A document may still contain useful principles outside its technology, but code examples and library-specific prescriptions are not binding elsewhere.

### Layer 3 — Project profile

Each repository may have one concise `rules/project-profile.md`. It records facts that must be discovered rather than guessed:

```markdown
# Project Profile

## Product and repository
- Product purpose:
- Repository type: monorepo | web app | mobile app | package
- Primary applications:

## Runtime and package management
- Node version:
- Package manager and version:
- Runtime:
- Module system:

## Technology choices
- Backend:
- Web:
- Mobile:
- Database:
- ORM:
- Validation:
- State management:
- Queue / broker:
- Cache:
- Unit test runner:
- E2E test runner:

## Architecture decisions
- Architectural style:
- Bounded contexts:
- Tenant model:
- Authorization model:
- API contract source:
- Event contract source:

## Commands (verified from package.json / CI)
- Install:
- Format check:
- Lint:
- Type check:
- Unit tests:
- Integration tests:
- E2E tests:
- Build:
- Local CI:

## Important paths
- Apps:
- Packages:
- Shared contracts:
- Database schema:
- Migrations:
- Tests:
- UI primitives:
- Design tokens:

## Explicit exceptions
- Rule:
- Reason:
- Scope:
- Risk:
- Approved by:
- Review / expiry:
```

Do not populate a project profile from assumptions. Inspect manifests, configuration, source structure, CI workflows, and ADRs.

## Portability corrections to apply when adopting this rulebook

The current technology-specific documents contain examples and assumptions tied to a particular monorepo shape. Treat the following as configuration, not universal truth:

- `pnpm` and `turbo` commands.
- Workspace names such as `@repo/mobile`.
- Paths such as `apps/api`, `apps/web`, `apps/mobile`, `packages/contracts`.
- Prisma as the ORM.
- TanStack Query, Table, Form, or Zustand.
- Vitest as the default runner and Jest for Expo.
- A specific database version or deployment provider.
- A particular object-storage provider.
- Mandatory soft deletion for every business entity.
- Audit logging on every state-changing operation.
- A single prescribed folder for all tests.

Verify whether each is a product invariant, a deliberate project architecture decision, or merely an example. If it is not applicable, mark it N/A with a reason; do not add the technology just to satisfy the document.

## Important rule: examples are not repository facts

Code snippets, package names, folder trees, CLI commands, environment variable names, and service versions in a rule document are illustrative unless the project profile confirms them.

The agent must inspect the actual repository before:
- importing a package;
- choosing a test command;
- adding a migration;
- writing a script;
- referring to a path;
- assuming a package manager;
- selecting a queue or broker;
- assuming an ORM's transaction semantics;
- assuming a framework version or rendering model.

## Conditional rules versus absolute rules

A rule should be absolute only when violating it is always wrong under the declared scope.

Examples:

- "Never commit credentials" is universal.
- "Use Prisma migrations" applies only to a Prisma project.
- "Use Vitest" applies only if Vitest is the selected runner.
- "Every business entity must be soft-deletable" is not universally correct; legal retention, privacy deletion, ephemeral data, and append-only records may require different lifecycle semantics.
- "Every state-changing call must create an audit record" must be scoped by the system's audit requirements and threat model; logging every low-value mutation can create cost, privacy, and noise problems.
- "Every function needs a unit test" is not a reliable universal proxy for coverage. Test observable behavior and risk, not line count.

Do not weaken a project-specific requirement simply because it is not universal. Preserve it in that project's profile or ADR.

## Project-specific gate configuration

`../04-quality-testing-and-verification/18-definition-of-done.md` describes categories of verification. The exact commands must come from the repository profile and CI configuration.

A task is not verified by running commands that do not exist, by substituting a weaker command, or by reporting a command from another repository. If a gate cannot run, report `NOT VERIFIED` and explain why.

## Root instruction entry point

Keep the standards in `rules/`. Do not create instruction files in every module.

Some agent products automatically discover a root instruction file; others can be configured to read a Markdown file or use repository settings. If a bootstrap file is required, create one root-level file only. Its entire job is to direct the agent to:

1. Read `rules/README.md`.
2. Read `rules/00-non-negotiables.md`.
3. Read `rules/32-ai-agent-execution-protocol.md` for non-trivial work.
4. Load only the task-relevant rules.
5. Follow the project profile.

The bootstrap must not duplicate the rulebook. Do not create nested copies.

## Red Flags & Anti-Patterns

| Red flag | Why it is wrong | Correct alternative |
|---|---|---|
| Copying the same full rulebook into every app/package | Creates conflicting versions and update drift | One root `rules/` directory |
| Assuming every repo uses pnpm | Commands may fail or invoke the wrong package manager | Inspect lockfiles and manifests; record the verified manager |
| Applying Prisma rules to a Drizzle/SQL repository | Couples the standard to a tool the repo does not use | Preserve database principles and use the selected ORM's semantics |
| Forcing Vitest into an Expo repo that uses Jest | Breaks the existing supported test environment | Follow the actual runner unless migration is approved |
| Treating examples as mandates | Turns illustrative snippets into accidental architecture | Mark examples clearly and verify project facts |
| Creating nested `AGENTS.md` files to fix discovery | Fragments authority and encourages local contradictions | One root adapter or direct root rulebook configuration |
| Treating every warning as a blocker | Produces noisy, unworkable gates | Define severity and blocking policy |
| Treating every rule as universally applicable | Forces irrelevant code and needless dependencies | Use applicability layers and N/A rationale |
| Quietly weakening a rule for convenience | Hides policy changes and creates inconsistent standards | Record an explicit exception with owner and review date |

## Review checklist

- [ ] Universal rules are genuinely cross-project.
- [ ] Technology-specific rules are conditional.
- [ ] Repository paths and commands are verified.
- [ ] Project profile is current.
- [ ] No nested instruction files were introduced.
- [ ] No duplicated source of truth was created.
- [ ] Exceptions are explicit and scoped.
