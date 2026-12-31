# ADR-0023: No admin page is indexed: a robots tag on every page, an `X-Robots-Tag` header and an empty sitemap

- **Status:** Accepted (accepted 2026-12-31). It reverses the "Admin indexing" decision of the
  [SEO plan](../initiatives/seo/IMPLEMENTATION-PLAN.md#decisions) for #10.
- **Decided by:** Owner: "Every admin page is `noindex` and leaves the sitemap, reversing part of #10" (#26). The header,
  keeping `robots.txt` open and the web pages that also leave the index were proposed in the plan; the owner did not
  choose them separately.
- **Related:** [ADR-0021](ADR-0021-shared-auth-package.md)
- **Source:** [#26](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/26) "Access",
  [#31](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/31),
  [#10](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/10), the
  [plan](../initiatives/auth-ui/IMPLEMENTATION-PLAN.md) (D8)

## Context

#10 made every admin route indexable, because admin had no sign-in and no real data, and asked to revisit that before
adding either. The auth screens add sign-in to admin: every page but the component showcase now needs an admin. Search
results would list sign-in pages and send people to redirects.

## Options

| Option                                                                         | For                                                             | Against                                                                                 |
| ------------------------------------------------------------------------------ | --------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| **`noindex` meta on every page, the header on every answer, an empty sitemap** | Covers pages, redirects, the 404, the sitemap and the API proxy | The showcase, which is public, leaves search results too                                |
| `Disallow: /` in `robots.txt`                                                  | One line                                                        | Crawlers never fetch the pages, so never see `noindex`; linked URLs can still be listed |
| Index the showcase, `noindex` the rest                                         | The showcase stays findable                                     | Not what #26 asks                                                                       |

## Decision

- **Every admin page asks not to be indexed.** `adminPage()` in `apps/admin/src/lib/pages.ts` sets `indexable: false`,
  which makes `routeHead` from `@repo/seo` emit `<meta name="robots" content="noindex, nofollow">` and leave out the
  canonical link and the structured data. The root route adds the same tag with `noindexTag()`, so the 404 has it too;
  a server test checks that each page has exactly one.
- **Every answer carries the header.** `apps/admin/src/server.ts` sets `X-Robots-Tag: noindex, nofollow`
  (`NOINDEX_DIRECTIVE`) on every response: pages, redirects, `sitemap.xml` and the `/api` proxy.
- **The sitemap is empty** but still served, so the address `robots.txt` names answers with a valid file.
- **`robots.txt` still allows crawling** (`Disallow:` with no path), so that crawlers fetch the pages and see `noindex`.
- **Web keeps its public pages indexed.** Its `/auth/*`, `/account*`, `/terms` and `/privacy` pages are `noindex` with no
  canonical, and `/todos` leaves the sitemap because it needs sign-in. The web sitemap is `["/"]`.
- **Pages whose address holds a token** (two-factor, reset, verify, magic link, and the admin invitation) add
  `<meta name="referrer" content="no-referrer">`.

`@repo/seo` gained `PageSeo.indexable?: false`, `NOINDEX_DIRECTIVE` and `noindexTag()` for this.

## Consequences

- **Good:** no admin address is indexed, whatever it answers.
- **Good:** `pnpm test:ssr` checks the one robots tag, the header, the empty sitemap and the redirects on the built app.
- **Bad:** the component showcase, which anyone may open, cannot be found through a search engine.
- The README's SEO section and the SEO plan's "Admin indexing" row described the old choice. The README now says this.

## Look at this again when

- The showcase should be found in search: index `/components*` only, and list those pages in the sitemap.
