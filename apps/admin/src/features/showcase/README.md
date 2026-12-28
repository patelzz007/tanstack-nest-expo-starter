# Component showcase

The admin app's `/components` pages: a catalog with search, a page per component with live examples, their source,
do's and don'ts and an overview, and a docs page with the API reference.

`generated/` is written by `pnpm --filter @repo/admin showcase` (see
[`@repo/showcase-generator`](../../../../../packages/showcase-generator/README.md)); never edit it by hand. Run it after
changing an example, its JSON or Markdown, the catalog, or a public type of `@repo/ui`.

## Families with and without documentation

A component in `showcase-catalog.ts` has a documented page, built from its folder in `examples/`. Every other family of
`packages/ui/src/components/examples/c-*.tsx` keeps a plain page listing those examples.

Not yet documented here: data grid, which the starter kit has no pages for.

## Split pages

A component with many heavy examples splits its page: give every entry of its `features.json` a `group`, and each
group gets its own route, `/components/<slug>/<group>`, linked from the component's page (which still shows every
example). The search and the docs page link to the group's route. The data table is split this way.

## Adding a family

1. Add `examples/<component>/` with:
   - one `<name>.tsx` per example, importing from `@repo/ui/...`,
   - `features.json` (the examples in page order, grouped) and `guidelines.json` (each do paired with a don't),
   - `overview.md` and `docs.md`.
2. Add the entry to `showcase-catalog.ts`, in its group, and take its modules out of `NOT_SHOWN_MODULES`.
3. Delete the family's `c-*` examples in `packages/ui` and the tests that only covered them.
4. Run `pnpm --filter @repo/admin showcase`. It names any schema problem, missing file or unlisted module.
5. Run the tests. The sweep in `test/showcase/` renders every example and uses each of its controls.
