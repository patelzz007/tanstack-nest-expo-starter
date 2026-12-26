# Project Profile

Facts and approved decisions for this repository. Where a toolkit rule names a different stack, this file wins.

## Product and repository

- Product purpose: starter template; no product domain yet
- Repository type: pnpm + Turborepo monorepo
- Primary applications: `apps/api`, `apps/web`, `apps/admin`, `apps/docs`, `apps/mobile`

## Runtime and package management

- Runtime: Node (`.node-version` 26, engines `>=24.11.0`)
- Package manager: pnpm 12.30.1
- Module system: ESM

## Technology choices

- Backend: NestJS 12 (port 4000)
- Web: TanStack Start, React, SSR (`apps/web` 3000, `apps/admin` 3001)
- Docs: Waku (3003, static)
- SolidJS: **placeholder only**. Its rules and skill stay available in case it is needed; nothing uses it.
- Next.js: not used. Its rules and skill do not apply.
- Mobile: Expo 58 with Uniwind
- Styling: Tailwind CSS v4
- UI kit: ReUI and shadcn on Base UI only; no Radix
- Database: PostgreSQL planned, **not connected**
- ORM: Prisma 8 (`contract.prisma`, `prisma contract emit`)
- Validation and contracts: Zod 4 (`packages/contracts`)
- State management, queue, cache: none
- Unit test runner: Vitest
- E2E test runner: Vitest e2e config in `apps/api` only

## Architecture decisions

- Style: DDD, hexagonal and selective CQRS when domain behaviour justifies them
- Bounded contexts, tenant model, authorization model, event contracts: none yet
- API contract source: `packages/contracts`
- ADRs: none yet; written as decisions are made

## Approved decisions

| Decision | Detail |
|---|---|
| Strict typing everywhere | Includes vendored ReUI and shadcn code and the examples |
| Updating vendored code | Conflicts with upstream changes are resolved by an AI coding agent |
| Coverage | 100% statements, branches, functions and lines |
| Delivery | One GitHub issue, one worktree and one pull request per meaningful change; a human merges |
| Soft delete | Compulsory for business records |
| CI | GitHub Actions, required on `main`; Docker is deferred |

## Commands

- Install: `pnpm install --frozen-lockfile`
- Format check: `pnpm format:check`
- Lint: `pnpm lint`
- Type check: `pnpm typecheck`
- Unit tests: `pnpm test`
- Build: `pnpm build`
- Local CI: `pnpm ci:local` (mirrors `.github/workflows/ci.yml`)
- Strict check: `pnpm strict` (tighten with `pnpm strict:update`)
- Coverage command: `pnpm coverage`
- Vendored UI update: `pnpm upstream:update` (see `packages/ui/README.md`)
- Skill validation: `python3 scripts/validate-claude-skills.py`

## Important paths

- Applications: `apps/*`
- Packages: `packages/{ui,contracts,database,quality-gates,upstream-sync,tailwind-config,typescript-config}`
- Shared contracts: `packages/contracts`
- Database schema: `packages/database/src/prisma/contract.prisma`
- UI primitives: `packages/ui/src/components`
- UI tests: `packages/ui/test`
- Design tokens: `packages/tailwind-config`

## Known gaps (not yet compliant)

Recorded on 2026-12-27. Plan: [strict and covered](../docs/initiatives/strict-and-covered/IMPLEMENTATION-PLAN.md).

- Lint and format skip `packages/ui/src/components/**`, and format also skips `hooks` and `lib`. Enabling lint on components reports 669 findings. Types, strictness and coverage do apply there.
- The stricter oxlint rules (`any`, `!`, assertions) do not list component sources; `pnpm strict` checks them.
- A few callbacks still rely on TypeScript method bivariance: data grid column meta and the shared cascader providers.
- UI behaviour is verified in jsdom, not in a real browser.
- Soft-delete fields are missing from the starter `User` and `Post` models.

The baselines in `quality/` are empty: any strict violation or uncovered line, branch or function fails CI.

## Explicit exceptions

- Rule: `13-ci-cd-and-quality-gates.md` asks for an approving review on `main`.
- Reason: the repository has one maintainer.
- Scope: `main` requires a pull request and the `verify` check, but no approval.
- Risk: changes merge without a second reviewer.
- Approved by: repository owner, 2026-12-26. Review when a second maintainer joins.
