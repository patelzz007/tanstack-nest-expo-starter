# Group report: apps

Scope: `apps/*`, `packages/{contracts,database,tailwind-config}`, and in `packages/ui` the hooks,
`lib`, `test/setup.ts` and the tests that match no component.

## Numbers

| Strict violations | Before | After |
| ----------------- | ------ | ----- |
| numeric-index     | 35     | 0     |
| return-type       | 17     | 0     |
| non-null          | 8      | 0     |
| cast              | 5      | 0     |
| access-modifier   | 5      | 0     |
| as-const          | 5      | 0     |
| unknown           | 3      | 0     |
| typeof            | 2      | 0     |
| **Total**         | **80** | **0** |

| Uncovered in scope | Before | After |
| ------------------ | ------ | ----- |
| statements         | 114    | 0     |
| branches           | 50     | 0     |
| functions          | 39     | 0     |
| lines              | 104    | 0     |

All 32 measured files in scope are at 100%. Repository totals after: statements 66.82%, branches
53.24%, functions 67.99%, lines 69.83% (the rest is outside this group).

Checks run at the end: `pnpm lint`, `pnpm format:check`, `pnpm typecheck` (10/10), `pnpm test`
(10/10), `pnpm build` (6/6) and skill validation passed. `pnpm coverage` passed all 1993 tests with
no count worse. `pnpm strict` exits 1 only because the baseline is now stale.

## Recurring problems

### Casts that hid a type the code could state

Root cause: a wider type was asserted where a runtime check or the right declaration was available.

```ts
// before
target === document ? window.scrollY : (target as HTMLElement).scrollTop;
// after
target instanceof Document ? window.scrollY : target.scrollTop;
```

The same applies to `e.relatedTarget as Node` (now `instanceof Node`), `type: "file" as const` (the
callback now declares its return type) and `[...values] as [number, number]` (now a typed tuple
built by destructuring). An `instanceof` check is verified at run time; a cast is not.

### Non-null assertions that were never needed

`DATABASE_URL!` in `db.ts` and `prisma.config.ts`: both options are already optional.

```ts
url: process.env["DATABASE_URL"]!; // before
url: process.env["DATABASE_URL"]; // after
```

Parsing it with Zod at import would have changed behaviour: the client is lazy, and it reports a
missing binding on first use. A test covers that.

### Loose module types

The admin example catalogue typed modules as `Record<string, unknown>` and cast the result to
`ComponentType`.

```ts
return (found ?? (() => null)) as ComponentType; // before
const parsed = componentSchema.safeParse(candidate); // after
if (parsed.success) return parsed.data;
```

`componentSchema` is a `z.custom` guard. Declaring the glob as `Record<string, ComponentType>` would
have been false: some files also export helpers.

### Unreachable branches

Deleted, not tested around:

- `useFileUpload`: `validateFile` repeated the size check that `addFiles` already makes, its two
  branches were identical, and `createPreview` / `generateUniqueId` handled `FileMetadata`, which
  never reaches them (new files are always `File`). `!newFiles` contradicted the parameter type.
- `useCopyToClipboard`: the `typeof window` test; the Clipboard API check covers a server.
- Admin example file names: regex group defaults that could not apply, replaced by one Zod parse.

### Effect that copied external state

Once the strict lint override covered the hooks, `useIsMobile` failed `set-state-in-effect`. It now
uses `useSyncExternalStore`, with `false` as the server value. One difference: a client-only mount
now gets the right answer on its first render, without first returning `false`.

## Bugs found

1. **Fixed: memory leak.** `useFileUpload` created an object URL for every file but released only
   image URLs. Covered by a test for a PDF.
2. **Fixed: React version mismatch.** `expo`'s peers resolved `react-dom@19.3.1` next to
   `react@19.3.0`. Adding `react-dom@19.3.0` to mobile aligned them. This changes the lockfile.
3. **Not fixed: single mode drops the old file for a rejected one.** `addFiles` clears the current
   file before validating the new one. It is upstream ReUI behaviour; changing it needs a decision.
4. **Not fixed: `formatBytes`.** It prints `512Bytes` without a space and loses the unit from 1024^9.
   Existing and new tests record this.

## Test setup

- New Vitest projects: `web`, `admin`, `docs`, `mobile`, `contracts`, `database`, each with a `test`
  script, so turbo and the root coverage run see the same tests.
- Server functions are tested by replacing `createServerFn`, so the Start RPC transport is not
  exercised. Docs replaces Waku's `Link`.
- **Mobile limit:** `react-native` and `expo-router` are mocked. The tests cover structure and
  props, not native rendering or styles. Real React Native tests need Jest (`jest-expo`), which
  would add a second test runner: a decision for the owner.
- The test "renders every example of the last family" is also what reaches the last generated
  `import.meta.glob` loader, which V8 reports as a statement of `examples.ts`. It takes the last
  family by name, so adding a family changes which examples it loads.

## Unfinished, or for a person

- `quality/strict-baseline.json` and `quality/coverage-baseline.json` are stale: run
  `pnpm strict:update` and `pnpm coverage:update` after merging the groups. Not edited here.
- `rules/project-profile.md` "Known gaps" still says lint ignores most of `packages/ui`; the hooks
  and `lib` are now linted. `oxfmt` still ignores them, to avoid reformatting vendored code.
- Coverage of `packages/ui/src/components/code-block/code-block.tsx` rose by one uncovered branch in
  one early run and not in the final one. It is timing-dependent and not in this scope.
- Bugs 3 and 4 above, and the mobile test runner.
- Not checked on a device or in a running browser; the changes to the apps are types and tests,
  apart from the admin catalogue, which has tests and builds.
