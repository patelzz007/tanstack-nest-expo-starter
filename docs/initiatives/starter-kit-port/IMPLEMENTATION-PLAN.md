# Implementation plan: starter kit port

Goal: the reusable web and mobile components of `patelzz007/nestjs-nextjs-turborepo-starter-kit` (commit `785e816c`), with their
showcase, in this repository. Scope, decisions and acceptance criteria are in
[#13](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/13). One branch (`port-starter-kit`) and one pull request.

| Task     | Outcome                                                                       | Depends on    | Verification                               | Status      |
| -------- | ----------------------------------------------------------------------------- | ------------- | ------------------------------------------ | ----------- |
| TASK-001 | Initiative records                                                            | —             | format check                               | Completed   |
| TASK-002 | ReUI/shadcn components updated from the registry                              | 001           | `pnpm ci:local`                            | Completed   |
| TASK-003 | `packages/tokens` wired into every app                                        | 001           | contrast and parity tests, `pnpm ci:local` | Completed   |
| TASK-004 | `packages/ui-kit-logic` and the shared values components use                  | 001           | `pnpm ci:local`                            | Completed   |
| TASK-005 | Web components, one commit per group, with examples, tests and guidance       | 003, 004      | `pnpm ci:local` per group                  | Not Started |
| TASK-006 | Accordion: starter kit features in this repository's design                   | 005           | tests, browser                             | Not Started |
| TASK-007 | Showcase in admin: snippets, do's and don'ts, One Dark Pro, JetBrains Mono    | 005           | `pnpm ci:local`, browser                   | Not Started |
| TASK-008 | `packages/ui-native`, by group                                                | 003, 004      | `jest-expo`, `pnpm ci:local`               | In Progress |
| TASK-009 | Expo gallery screens with snippets and guidance                               | 008           | `jest-expo`, Android bundle export         | Not Started |
| TASK-010 | Registry changes from TASK-002 carried into the ported versions               | 005           | `pnpm ci:local`                            | Not Started |
| TASK-011 | README, project profile, API change list, pull request                        | 006, 007, 009 | CI green                                   | Not Started |
| TASK-012 | No `.py`, `.mjs` or `.cjs` files: the skill validator rewritten in TypeScript | 001           | same skills checked, CI green              | Completed   |

Risks: about 450,000 lines including both showcases; strict typing may force API changes in generic components; device-only
behaviour on mobile is not covered by tests.
