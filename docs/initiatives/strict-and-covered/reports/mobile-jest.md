# apps/mobile: real React Native rendering tests (Jest)

Vitest mocks `react-native` and `expo-router` with DOM elements, so nothing rendered with React Native.
Jest (`jest-expo`) now renders the screens with the real libraries. `pnpm test` runs both runners.

## Layout

| Runner | Directory                  | Purpose                                                        |
| ------ | -------------------------- | -------------------------------------------------------------- |
| Vitest | `apps/mobile/test/`        | Feeds the repository coverage gate (v8). Unchanged.            |
| Jest   | `apps/mobile/native-test/` | Real React Native and expo-router. Not counted by the v8 gate. |

The two cannot pick up each other's files: Vitest includes `test/**/*.test.tsx`, Jest has
`roots: ["<rootDir>/native-test"]`. The script is `vitest run && jest --ci`.

No Vitest test was removed. Both are needed for 100% coverage of `apps/mobile/src`, because Jest
coverage does not feed the root gate.

## What the Jest tests assert

- `HomeScreen` renders both lines of text.
- `renderRouter('./src/app')` opens `/`, shows the home screen, and the native stack header config is
  `hidden`. Setting `headerShown: true` in the layout made this test fail, then the change was reverted.

## Versions

| Package                         | Version  | Source                                                     |
| ------------------------------- | -------- | ---------------------------------------------------------- |
| `jest-expo`                     | ~58.0.18 | `expo/bundledNativeModules.json`, and `expo install`       |
| `jest`                          | ~30.5.2  | chosen by `expo install`                                   |
| `@jest/globals`                 | ^30.5.2  | matches Jest                                               |
| `@react-native/jest-preset`     | 0.88.2   | peer of `jest-expo`, matches `react-native`                |
| `@testing-library/react-native` | ^14.1.1  | latest; its `render` is async                              |
| `test-renderer`                 | 1.3.0    | peer of the testing library, same version `jest-expo` uses |

`npx expo install` resolved the versions, then failed with `spawn ENOEXEC` when it launched pnpm. The
packages were added with `pnpm add` using those versions. `npx expo install --check` afterwards reports
that dependencies are up to date.

## Configuration notes

- `pnpm-workspace.yaml`: `'@parcel/watcher': false` under `allowBuilds`. Jest 30 depends on it, and pnpm
  fails an install with an undecided build script. Its prebuilt binaries are used.
- `global.css` is mapped to `native-test/style-stub.js`; Jest cannot parse Tailwind CSS.
- The Jest config lives in `package.json`, so there is no config code to type.

## Results (after deleting every `node_modules`)

`install --frozen-lockfile`, `format:check`, `lint`, `strict` (no change from the baseline),
`typecheck`, `test`, `coverage` and `build` exit 0. `apps/mobile/src` is 100% statements, branches,
functions and lines.

## Open items

- Uniwind styles are not compiled under Jest (or Vitest). `className` effects still need a device check.
- `pnpm coverage` passes but prints "the baseline is stale" for `packages/ui` entries. This change does
  not touch them; `quality/*.json` was left alone.
- Not run on Linux CI; verified on macOS only.
