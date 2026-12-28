# @repo/ui

ReUI and shadcn components, hooks and examples on Base UI. The code under `src/` is ours to edit.

## Labels and languages

Every component reads in English on its own and takes a `labels` prop to replace single strings. To change the language of the whole app, mount one provider at the root:

```tsx
<UiKitLanguageProvider language="ms">{children}</UiKitLanguageProvider>
```

The packs are `en`, `ms`, `zh-Hans` and `ta` (`src/lib/labels/messages`); packs other than English load on demand, so wrap the provider in `Suspense`. `UiKitLabelsProvider` takes a custom label set instead. A component's own `labels` prop wins over the provider. A new component with copy adds its family to `src/lib/labels/ui-kit-labels.ts`, to each catalogue, and reads it with `useUiKitLabels`.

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
