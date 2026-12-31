# @repo/ui

ReUI and shadcn components, hooks and examples on Base UI. The code under `src/` is ours to edit.

## Labels and languages

Every component reads in English on its own and takes a `labels` prop to replace single strings. To change the language of the whole app, mount one provider at the root:

```tsx
<UiKitLanguageProvider language="ms">{children}</UiKitLanguageProvider>
```

The packs are `en`, `ms`, `zh-Hans` and `ta` (`src/lib/labels/messages`); packs other than English load on demand, so wrap the provider in `Suspense`. `UiKitLabelsProvider` takes a custom label set instead. A component's own `labels` prop wins over the provider. A new component with copy adds its family to `src/lib/labels/ui-kit-labels.ts`, to each catalogue, and reads it with `useUiKitLabels`.

## Sign-in pieces

Written here for the web and admin sign-in screens (#26) rather than vendored. Like the rest of the kit they hold no auth
logic and no copy: the app passes every string, and the forms themselves live in `@repo/auth/web`.

| Component             | What it is                                                                                                                                                                                                                   |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `auth-layout`         | The frame of a sign-in page: from `lg` up a dark brand panel (mark, name, headline, three points, footer) beside the form; below it the form alone under the brand tile. It renders the page's `<main>`, so a page adds none |
| `brand-mark`          | The product's cube from `@repo/tokens`, bare (`glyph`) or on the gradient tile (`tile`). Decorative unless it gets a `label`                                                                                                 |
| `provider-logo`       | A sign-in provider's logo from plain glyph data (`SvgGlyph`); a hex fill keeps its colour, `currentColor` takes the text colour                                                                                              |
| `provider-buttons`    | The "Or continue with" divider and one labelled outline button per provider, two to a row; `pendingId` shows a spinner on one and disables the rest                                                                          |
| `password-field`      | A labelled `PasswordInput` with its description and error wired to `aria-describedby`; the ref goes to the input                                                                                                             |
| `theme-toggle-button` | An icon button named for the theme it moves to. Needs the app's `ThemeProvider`                                                                                                                                              |

The panel's glows and the tile's gradient are an owner-approved exception to the design rules, for these screens only
(see "Explicit exceptions" in the [project profile](../../rules/project-profile.md#explicit-exceptions)). The admin
showcase lists them in `NOT_SHOWN_MODULES`; the sign-in pages show them.

## Tests

A test sits in a `__tests__/` folder beside the code it tests (rule 11): `src/components/code-block/code-block.tsx` is tested in `src/components/code-block/__tests__/code-block.test.tsx`, `src/lib/table/storage.ts` in `src/lib/table/__tests__/table-storage.test.ts`. A test of several modules sits beside the one it is mainly about. Tests import the kit as `@repo/ui/...`, as an app does.

A fixture or harness that only one folder's tests use sits in that `__tests__/` folder (`cascader-fixtures.tsx`, `gantt-testing.tsx`). `test/` holds the setup and the helpers that tests in several folders share (`axe.ts`, `table-engine-test-harness.tsx`, `resize-observer-stub.ts` and the like); the tests of those helpers sit in `test/__tests__/`. Vitest collects only `src/**/__tests__/` and `test/__tests__/`, coverage leaves `__tests__/` out, and nothing outside this package imports a `__tests__/` folder.

```sh
pnpm --filter @repo/ui test       # every test of the kit
pnpm --filter @repo/ui coverage   # the same, with a coverage summary of the kit alone
```

The coverage gate reads the root run (`pnpm coverage`), where every workspace's tests count: a few lines of the kit are covered only by tests outside it, so the summary of the kit alone is just under 100%.

## Adding and updating vendored code

`upstream/` holds an untouched registry copy of every vendored file, and `upstream/manifest.json` says which registry item each one came from. It is the base of a three-way merge, so never edit it by hand. Lint, formatting, type checks, tests, coverage, the strict check and Tailwind all ignore it.

```sh
pnpm --filter @repo/ui run add @reui/<name>   # install, flatten and record the upstream copy
pnpm upstream:update                          # merge the current registry versions into src/
```

`update` downloads every vendored item, so it takes a few minutes and waits out the registry's rate limit. If a download fails, nothing is written. Start from a clean `git status`, so the diff shows exactly what the update did.

### Resolving an update

The report groups the files it touched:

| Group              | Meaning                                                   | What to do                                                                 |
| ------------------ | --------------------------------------------------------- | -------------------------------------------------------------------------- |
| `updated`, `added` | A file we had not edited, or a new file of an item we use | Review the diff                                                            |
| `merged`           | Our edits and the upstream change applied cleanly         | Review the diff; a clean merge can still be wrong                          |
| `conflicted`       | The file holds conflict markers; the command exits with 1 | Resolve them, as below                                                     |
| `unresolved`       | Skipped, because an earlier conflict is still there       | Resolve it, then run `update` again                                        |
| `deleted`          | Upstream changed a file that we removed                   | Nothing                                                                    |
| `gone`             | The registry no longer offers the file                    | Keep or delete it; if deleted, remove its manifest entry and upstream copy |

Each conflict shows `ours`, `previous upstream` and `new upstream`. Keep our intent (strict types, Base UI only, our fixes) and apply what changed between the previous and the new upstream. Remove all the markers, and leave `upstream/` as the update wrote it: it is already the new base.

### Verifying an update

1. `grep -rnE '^(<{7}|>{7}) ' src` prints nothing.
2. `pnpm format && pnpm check && pnpm coverage && pnpm build` pass. Upstream code often arrives with `any` or casts, which the strict check rejects until they are fixed. A missing import means upstream now needs another item: `add` it.
3. New dependencies of an item are not installed by `update`. A module that cannot be found names the package to add.
4. Look at the changed components in `apps/admin`.

Commit `src/` and `upstream/` together.
