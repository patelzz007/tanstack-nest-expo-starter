# tanstack-nest-expo-starter

![tanstack-nest-expo-starter: NestJS API, TanStack Start web and admin, Waku docs and Expo mobile in one TypeScript monorepo](.github/og.png)

<p align="center">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" />
  <img alt="NestJS 12" src="https://img.shields.io/badge/NestJS_12-E0234E?style=for-the-badge&logo=nestjs&logoColor=white" />
  <img alt="TanStack Start" src="https://img.shields.io/badge/TanStack_Start-111827?style=for-the-badge&logo=tanstack&logoColor=white" />
  <img alt="Expo 58" src="https://img.shields.io/badge/Expo_58-000020?style=for-the-badge&logo=expo&logoColor=white" />
  <img alt="Tailwind v4" src="https://img.shields.io/badge/Tailwind_v4-0EA5E9?style=for-the-badge&logo=tailwindcss&logoColor=white" />
  <img alt="Base UI" src="https://img.shields.io/badge/Base_UI-18181B?style=for-the-badge&logo=baseui&logoColor=white" />
  <img alt="Prisma 8" src="https://img.shields.io/badge/Prisma_8-2D3748?style=for-the-badge&logo=prisma&logoColor=white" />
  <img alt="Zod" src="https://img.shields.io/badge/Zod-3E67B1?style=for-the-badge&logo=zod&logoColor=white" />
  <img alt="Turborepo" src="https://img.shields.io/badge/Turborepo-EF4444?style=for-the-badge&logo=turborepo&logoColor=white" />
  <img alt="pnpm" src="https://img.shields.io/badge/pnpm-F69220?style=for-the-badge&logo=pnpm&logoColor=white" />
</p>

<p align="center">
  <b>One repository. Five apps. Shared types and design tokens.</b>
</p>

<p align="center">
  <a href="#-quick-start">Quick start</a> ·
  <a href="#-architecture">Architecture</a> ·
  <a href="#-ui-components">UI components</a> ·
  <a href="#-commands">Commands</a> ·
  <a href="#-roadmap">Roadmap</a>
</p>

## ✨ Highlights

- 🔗 **Shared contracts:** Zod schemas type both the API and the frontends
- 🎨 **Shared design tokens:** Tailwind v4 on web and, through Uniwind, on mobile
- 🧩 **Large UI kit:** web and native components with live showcases of 106 families each, web on Base UI
- 🛡️ **Strict types:** no `any`, `unknown` or `never` in low-level components, enforced by a check
- 🧪 **Tested:** 100% coverage, enforced in CI
- ⚡ **Fast tooling:** [Vite+](https://viteplus.dev/) (Vite 8, Vitest, Oxlint, Oxfmt), Turborepo, `tsrs` and SWC

## 🚀 Quick start

You need **Node 24.11+** and **pnpm 12**. A database is not required yet.

```sh
git clone https://github.com/patelzz007/tanstack-nest-expo-starter.git
cd tanstack-nest-expo-starter
pnpm install
pnpm dev
```

| App       | Built with           | Open                                       |
| --------- | -------------------- | ------------------------------------------ |
| 🛠️ API    | NestJS 12 (ESM, SWC) | http://localhost:4000 (Swagger at `/docs`) |
| 🌐 Web    | TanStack Start, SSR  | http://localhost:3000                      |
| 🧑‍💼 Admin  | TanStack Start, SSR  | http://localhost:3001                      |
| 📚 Docs   | Waku                 | http://localhost:3003                      |
| 📱 Mobile | Expo 58 + Uniwind    | Metro on port 8081                         |

Each app that reads environment variables has a `.env.example`. Copy it to `.env` to change the defaults.

## 🔎 SEO and server rendering

Web and admin render every page on the server; docs are prerendered. Each page has its own title, description,
canonical link, sharing tags and structured data, and each app serves `sitemap.xml`, `robots.txt` and a real 404.

Set the public address of each app before building it: `VITE_SITE_URL` for web and admin, `SITE_URL` for docs.
Without it, links point at the local development address. `pnpm test:ssr` builds the apps and requests every route.

No admin page is indexed: each has a `noindex` tag, every answer has an `X-Robots-Tag` header, and the sitemap is empty
([ADR-0023](docs/decisions/ADR-0023-admin-noindex.md)). On web, the auth, account, terms and privacy pages are `noindex`
too, and the sitemap lists `/`.

## 🏗 Architecture

```mermaid
flowchart LR
  web[Web] --> api[API]
  admin[Admin] --> api
  mobile[Mobile]
  docs[Docs]

  ui([ui]) -.-> web
  ui -.-> admin
  contracts([contracts]) -.-> api
  contracts -.-> web
  contracts -.-> admin
  tokens([tokens]) -.-> ui
  ui -.-> docs
  tokens -.-> mobile
  native([ui-native]) -.-> mobile
  logic([ui-kit-logic]) -.-> ui
  logic -.-> native
  database([database])
```

Solid arrows are HTTP calls; dotted arrows are shared packages. `database` is set up but not yet connected to the API.

<details>
<summary><b>📁 Folder layout</b></summary>

```text
apps/
  api/                 NestJS API
  web/                 public web app
  admin/               admin panel and web component showcase
  docs/                documentation site
  mobile/              Expo app and native component gallery
packages/
  ui/                  web components
  ui-native/           React Native components
  ui-kit-logic/        logic shared by the two kits
  showcase-generator/  builds the showcases' source and API listings
  contracts/           endpoint definitions, schemas and types
  query/               TanStack Query over the API, offline queue and web proxy
  auth/                auth ports, outcomes and steps, the unconnected gateway, the tests' fake, and the web forms
  database/            Prisma 8 contract and client
  tokens/              design tokens, generated CSS and icons
  seo/                 head tags, sitemap, robots.txt and page compression
  typescript-config/   shared tsconfig files
```

</details>

## 🔌 Talking to the API

```tsx
const { data } = api.todos.list.useQuery();
const { mutate } = api.todos.update.useMutation();
```

Web, admin and mobile call the API the way tRPC is called, with types from `packages/contracts`. Web and admin render their
data on the server and reach the API through their own `/api` route; mobile keeps its data and unsent changes on the
phone. `/todos` in each app is a demo of all of it, held in the API's memory.

Both sides are layered, and lint keeps each layer's imports pointing inward
([ADR-0019](docs/decisions/ADR-0019-todos-context-ddd-hexagonal-cqrs.md), [ADR-0020](docs/decisions/ADR-0020-clients-hexagon.md)):

```text
API: apps/api/src/contexts/todos               Clients: web, admin and mobile
  presentation/http   controllers                features/todos               screens
  application         commands, queries, ports   features/todos/application   queries, commands, cache
  domain              the Todo aggregate         @repo/query                  ports, queries/, commands/, cache
  infrastructure      in-memory adapters         adapters                     browser, server render, phone
```

The API's rules live in its domain; the clients have none of their own, and what they show before an answer is a guess
that the answer replaces.

| Read                                                                             | For                                             |
| -------------------------------------------------------------------------------- | ----------------------------------------------- |
| [Use the API in a screen](docs/guides/use-the-api.md)                            | Reading, changing, live updates, offline, tests |
| [Add a resource](docs/guides/add-a-resource.md)                                  | One example from the contract to the screens    |
| [Dos and don'ts](docs/guides/dos-and-donts.md)                                   | Mistakes that are easy to make                  |
| [Run, deploy and troubleshoot](docs/guides/run-deploy-and-troubleshoot.md)       | Variables, deployment, error messages           |
| [Decision records](docs/decisions/README.md)                                     | Why it is built this way                        |
| [Layers of the API](docs/decisions/ADR-0019-todos-context-ddd-hexagonal-cqrs.md) | DDD, hexagonal and CQRS in the todos            |
| [Layers of the clients](docs/decisions/ADR-0020-clients-hexagon.md)              | Ports, queries and commands in the apps         |

Admin can also lock, restore and reset todos. Set the same `ADMIN_API_KEY` for the API and the admin app in production.
Admin's `/api` proxy adds that key for any caller, and nobody can sign in until #41, so anyone who can open the admin
site can use those features.

## 🔐 Sign in

Web, admin and mobile have sign-in, registration, recovery, two-factor, passkey and account screens (#26). They are
UI only until the API's auth endpoints are connected (#41): nobody is signed in, and every form says "Sign-in is not
connected yet." The tests run them on a fake. The shared pieces are in `packages/auth`; each app has its own
`features/auth`, layered as its todos are.

| Read                                                                                                              | For                                                      |
| ----------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| [packages/auth](packages/auth/README.md)                                                                          | Entry points, wiring an app, the tests' fake             |
| [ADR-0021](docs/decisions/ADR-0021-shared-auth-package.md)                                                        | Why one package, and how each app's auth is layered      |
| [ADR-0026](docs/decisions/ADR-0026-auth-screens-ui-only.md)                                                       | UI only until #41, the fake for tests, and what it costs |
| [web](apps/web/README.md), [admin](apps/admin/README.md), [mobile](apps/mobile/README.md#sign-in-and-the-account) | Routes, guards and return-to in each app                 |

## 🧩 UI components

Web components live in `packages/ui/src/components` and are shared by web and admin; their React Native counterparts live in `packages/ui-native`.

👀 **Browse them** at http://localhost:3001/components while `pnpm dev` is running, or in the gallery screen of the Expo app. Each page shows live examples with their source, an API reference, and do's and don'ts.

```sh
pnpm dlx shadcn@latest search @reui -q button   # find
pnpm --filter @repo/ui run add @reui/c-button-1 # install
```

> [!TIP]
> Use the `add` script instead of calling shadcn directly: it moves ReUI files out of the `reui` folder. Only the free `c-*` items work without a licence.

> [!WARNING]
> The vendored files have local changes. Re-adding an existing component overwrites them.

<details>
<summary><b>🔧 What was changed</b></summary>

- Removed `any`, `unknown` and `never` from low-level components
- Rebuilt `command` on Base UI instead of `cmdk`
- Copied `shadcn/tailwind.css` to `styles/shadcn.css`
- Replaced the shadcn `alert` and `badge` with the ReUI versions
- Fixed bugs in several components, covered by tests in `__tests__/` folders beside them

</details>

The ReUI MCP server is configured in `.mcp.json`. To sign in, start Claude Code in this folder, run `/mcp` and pick `reui`.

## 📜 Commands

| Command                                                 | Does                                                          |
| ------------------------------------------------------- | ------------------------------------------------------------- |
| `pnpm dev`                                              | Start everything                                              |
| `pnpm build`                                            | Build all apps and packages                                   |
| `pnpm test`                                             | Run tests                                                     |
| `pnpm test:ssr`                                         | Request every route from the built apps                       |
| `pnpm run pkill`                                        | Stop whatever holds the dev ports                             |
| `pnpm typecheck`                                        | Type-check with `tsrs`                                        |
| `pnpm lint`                                             | Lint with `vp lint` (Oxlint)                                  |
| `pnpm format`                                           | Format with `vp fmt` (Oxfmt)                                  |
| `pnpm check`                                            | Format check, lint, strict, architecture, type-check and test |
| `pnpm architecture`                                     | Rule 60's checks that need more than one file                 |
| `pnpm generate:feature <name> --app web\|admin\|mobile` | Start a feature: its screen, `index.ts` and a test            |

Run one app with `pnpm turbo run dev --filter=@repo/web`.

## 🎨 Theme

Edit the token source in `packages/tokens/src`, run `pnpm --filter @repo/tokens generate` and commit what it writes: the web and mobile CSS, the favicons and the launch assets. See [packages/tokens](packages/tokens/README.md).

## 🗄 Database

Every date and time is epoch milliseconds: `Int8Number` columns in the database, numbers in the API.

Edit `packages/database/src/prisma/contract.prisma`, then run:

```sh
pnpm --filter @repo/database contract:emit
```

PostgreSQL 15+ is needed only once you start running queries or migrations.

## 🗺 Roadmap

- [x] Monorepo scaffold with five apps
- [x] UI kit with tests and previews
- [ ] Connect the API to PostgreSQL
- [ ] Docker
- [x] CI
- [x] Native UI kit and component showcases
