# ADR-0014: Filters live in the address, through TanStack Router

- **Status:** Accepted (accepted 2026-12-30). It replaced nuqs, which was in the plan for a short time.
- **Decided by:** Owner: no nuqs
- **Related:** [ADR-0008](ADR-0008-two-kinds-of-pages.md)
- **Source:** [#20](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/20),
  [#23](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/23)

## Context

A filtered list should survive a reload, open from a shared link, work with the Back button, and be in the HTML that the
server sends. So the filter has to be in the address, and the route's loader has to be able to read it.

## Options

| Option                                          | For                                                   | Against                                                                                                                               |
| ----------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| **TanStack Router's `validateSearch` with Zod** | Already installed; the loader and links get the types | Each page writes its own rules for defaults and typing                                                                                |
| [nuqs](https://nuqs.dev/)                       | Short hooks per value; also works in Next.js          | One more library; its TanStack Router adapter was [experimental](https://nuqs.dev/docs/adapters) and did not yet cover TanStack Start |
| React state                                     | Simple                                                | Lost on reload; not in a link; unknown to the server                                                                                  |

## Decision

A page's search parameters are a Zod schema, given to `validateSearch`. The loader receives them through `loaderDeps`, and
the component reads them with `Route.useSearch()` and changes them with `navigate`.

## Consequences

- **Good:** the server renders the filtered page, and a link to it is type-checked.
- **Good:** a value that makes no sense is dropped with `.catch(undefined)`, so a mistyped address still opens the page.
- **Bad:** the router reads `?text=2024` as a number. A text parameter has to turn it back into text, as
  [models/todos-search.ts](../../apps/web/src/features/todos/models/todos-search.ts) does.
- **Bad:** while someone types, each letter would become a step for the Back button. The page has to replace the step
  itself, as [todos.tsx](../../apps/web/src/routes/todos.tsx) does.
- Mobile is separate: it uses the parameters of Expo Router, also checked with Zod.

## Look at this again when

- Several pages repeat the same code for defaults and typing. Move that into a helper first.
