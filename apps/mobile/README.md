# @repo/mobile

The Expo app (expo-router, Uniwind). The start screen leads to the **component gallery** (`/showcase`): every component
of `@repo/ui-native`, family by family, each with a screen of live examples, the exact source of each in a copyable code
block, Do / Don't pairs, an overview and FAQ, and a docs screen with the API reference.

## The gallery

| Where                                 | What it holds                                                                 |
| ------------------------------------- | ----------------------------------------------------------------------------- |
| `src/app/showcase/`                   | The routes                                                                    |
| `src/features/showcase/examples/`     | One folder per component: examples, `features.json`, `guidelines.json`, prose |
| `src/features/showcase/generated/`    | Written by `@repo/showcase-generator`. Do not edit                            |
| `src/features/showcase/showcase-*.ts` | Catalog, search and screens                                                   |

After changing an example, its manifests or prose, or a kit component's props:

```bash
pnpm --filter @repo/mobile showcase
```

A test in `packages/showcase-generator` fails when the committed modules are out of date. A new kit component must be in
`showcase-catalog.ts` (or listed there as not shown).

## Checks

- `pnpm --filter @repo/mobile test`: jest-expo (Vitest cannot load React Native's sources). The showcase tests render
  every example and use its controls.
- `pnpm coverage` at the root also writes this app's Jest report, held to the same baseline as the Vitest one.
- `npx expo export --platform android` checks that the app bundles. Device behaviour is checked by hand.
