# SEO and server rendering: implementation plan

Issue: [#10](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/10). Approved by the owner on 2026-12-30
("go ahead", extended to `apps/docs`). Branch `task/seo`.

## Decisions

| Decision         | Detail                                                                                                 |
| ---------------- | ------------------------------------------------------------------------------------------------------ |
| Shared mechanism | `@repo/seo`: pure functions for head tags, sitemap, `robots.txt`; three consumers                      |
| Site URL         | `VITE_SITE_URL` (web, admin), `SITE_URL` (docs), read at build time; defaults to the local dev address |
| Admin indexing   | All routes are public: no sign-in or real data exists. Revisit before adding either                    |
| Previews         | Rendered on the server, each in its own `Suspense` boundary                                            |
| Server tests     | `test:ssr` requests every route from the built apps; runs in CI after the build                        |
| Lighthouse       | Run locally and recorded in the progress log; no new CI tool                                           |

## Tasks

| ID     | Task                                                   | Acceptance                                                                    |
| ------ | ------------------------------------------------------ | ----------------------------------------------------------------------------- |
| SEO-01 | `@repo/seo` package with tests                         | 100% coverage                                                                 |
| SEO-02 | Web: per-route head, 404, sitemap, robots, share image | Server tests pass                                                             |
| SEO-03 | Admin: the same, for every showcase route              | Titles and descriptions unique across the sitemap                             |
| SEO-04 | Admin: previews in the server HTML                     | No client-only fallback in any route's HTML; no hydration errors in a browser |
| SEO-05 | Docs: head, 404, sitemap, robots, share image, `lang`  | Server tests pass                                                             |
| SEO-06 | CI, Turborepo, env examples, project profile           | `pnpm ci:local` passes                                                        |
| SEO-07 | Lighthouse SEO and Core Web Vitals on main pages       | SEO passes; vitals recorded                                                   |
| SEO-08 | Pull request and pipeline                              | `verify` is green                                                             |
