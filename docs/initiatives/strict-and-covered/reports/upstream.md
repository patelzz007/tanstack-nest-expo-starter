# Upstream copies and updates for vendored UI code

## What was built

- `packages/ui/upstream/`: the registry copy of every vendored file, formatted with the repository's oxfmt settings, and `manifest.json` (file to registry item).
- `packages/upstream-sync` (`@repo/upstream-sync`): strict TypeScript commands `snapshot`, `update` and `add`. They replace `packages/ui/scripts/add.mjs` and `flatten-reui.mjs`.
- `packages/ui/README.md`: how to resolve and verify an update.
- `upstream/` is excluded from lint, format check and the strict check. It is outside every typecheck, test, coverage and Tailwind input already. A build with a marker class in `upstream/` produced no CSS for it, while the same kind of marker in `src/` did.

The copies are made by running the installed shadcn CLI on downloaded items inside an empty scratch project under `upstream/.tmp`, so import aliases and icons come out as `add` writes them. Items are reduced to their names and TypeScript files first, so they cannot install packages or edit CSS. Nothing downloaded is executed.

## Numbers

1447 files under `packages/ui/src`; 1444 mapped (1351 ReUI, 61 shadcn, 32 SVGL).

| Result against upstream, both formatted                                | Files |
| ---------------------------------------------------------------------- | ----- |
| Identical                                                              | 1073  |
| Differ only by the `"use client"` directive (and the comment above it) | 280   |
| Differ in code or comments                                             | 91    |

Not mapped, because no registry item provides them: `lib/types.ts`, `styles/globals.css`, `styles/shadcn.css`. The first two are our own; `shadcn.css` was hand-copied from the `shadcn` package, so `update` does not refresh it.

### Why files differ

- `"use client"`: with `rsc: false`, the CLI removes the directive from only some files, depending on the order of a batch. The stored copies keep what the registry wrote, so our removal survives a merge.
- The other 91 are in the data grid, event calendar, Gantt, filters, cascader, command, their examples, nine logos and a few single components. Spot checks of about 20 showed local edits: stricter generics and types, the Base UI command component in place of `cmdk`, `useId` in logos, a real link in pagination, vertical keys in the carousel, timer cleanup in `use-copy-to-clipboard`, and renamed comments.

The repository has one initial commit, so history cannot prove that each difference is our edit rather than an upstream change made since installation. Any such upstream change is now part of the base and will not be offered by a later `update`.

## Verification

- `pnpm lint`, `pnpm format:check`, `pnpm strict`, `pnpm typecheck`, `pnpm test`, `pnpm coverage`, `pnpm build` and skill validation passed. No baseline changed.
- `packages/upstream-sync/src`: 100% statements, branches, functions and lines. Its tests use real `oxfmt` and `git`, a fake shadcn CLI and fake registries, and cover a clean merge and a conflict.
- Against the live registries: a second snapshot left `upstream/` byte-identical, and an `update` right after it changed nothing and exited 0. No live upstream change was available to merge.

## Limits

- `snapshot` is the one-time bootstrap and refuses to run again, because a new base would hide upstream changes.

- `update` does not install new npm dependencies or new `registryDependencies`; type checking reveals both.
- `update` leaves new shadcn files that only a new item provides; use `add`.
- The strict check now skips `packages/ui/upstream/` (`packages/quality-gates/src/run.ts`, with a test).
- `rules/project-profile.md` does not yet list `packages/upstream-sync`.
