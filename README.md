# nestjs-tanstack-expo-turborepo

## Layout

| Path                         | What                                               | Dev URL                                    |
| ---------------------------- | -------------------------------------------------- | ------------------------------------------ |
| `apps/api`                   | NestJS 12 (ESM, SWC)                               | http://localhost:4000 (Swagger at `/docs`) |
| `apps/web`                   | TanStack Start, SSR                                | http://localhost:3000                      |
| `apps/admin`                 | TanStack Start, SSR                                | http://localhost:3001                      |
| `apps/docs`                  | Waku                                               | http://localhost:3003                      |
| `apps/mobile`                | Expo 58 + Uniwind                                  | Metro on 8081                              |
| `packages/ui`                | shadcn/ReUI components (Base UI) for web and admin |                                            |
| `packages/contracts`         | Zod schemas and types shared by BE and FE          |                                            |
| `packages/database`          | Prisma 8 (not yet used by the API)                 |                                            |
| `packages/tailwind-config`   | Tailwind v4 theme tokens                           |                                            |
| `packages/typescript-config` | Shared tsconfig                                    |                                            |

## Commands

```sh
pnpm install
pnpm dev            # everything
pnpm build
pnpm typecheck      # tsrs
pnpm test
pnpm lint           # oxlint
pnpm format         # oxfmt
pnpm check          # format check, lint, typecheck, test
```

Run one app: `pnpm turbo run dev --filter=@repo/web`.

Each app that reads env vars has a `.env.example`; copy it to `.env`. The defaults work without it.

## UI components

All components live flat in `packages/ui/src/components`, shared by web and admin. They are built on Base UI. ReUI demo files are in `components/examples`, and admin previews them at http://localhost:3001/components.

```sh
pnpm dlx shadcn@latest search @reui -q button
pnpm --filter @repo/ui run add @reui/c-button-1
```

Use the `add` script rather than calling shadcn directly: it moves ReUI files out of the `reui` folder. Only the free `c-*` items work without a licence.

The vendored files have local changes, so re-adding an existing component overwrites them:

- no `any`, `unknown` or `never` in low-level components (`pnpm --filter @repo/ui check:types`, also part of `typecheck`)
- `command` is built on Base UI instead of `cmdk`
- `styles/shadcn.css` is a copy of `shadcn/tailwind.css`
- ReUI's `alert` and `badge` replace the shadcn ones

Tests are in `packages/ui/test` (`pnpm --filter @repo/ui test`).

The ReUI MCP server is configured in `.mcp.json`. To sign in, start Claude Code in this folder, run `/mcp` and pick `reui`.

## Theme

`packages/tailwind-config`: `brand.css` is shared by all platforms. `web.css` and `native.css` hold the same tokens in two formats, so change both together.

## Database

Edit `packages/database/src/prisma/contract.prisma`, then:

```sh
pnpm --filter @repo/database contract:emit
```

PostgreSQL 15+ is needed only once you start running queries or migrations.
