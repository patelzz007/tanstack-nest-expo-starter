# @repo/mobile

The Expo app (expo-router, Uniwind). The start screen shows whether the API is up and leads to two places:

- **Todos** (`/todos`): the demo of `@repo/query` on a phone. It works offline and follows what others change.
- **Component gallery** (`/showcase`): every component of `@repo/ui-native`, family by family, each with a screen of live
  examples, the exact source of each in a copyable code block, Do / Don't pairs, an overview and FAQ, and a docs screen
  with the API reference.

## The API's address

`EXPO_PUBLIC_API_URL`, see `.env.example`. A development build may leave it out: it then looks for the API on port 4000
of the computer that runs the emulator. An emulator with Android API 37 or later may block that until Expo Go is allowed
to reach the local network: `adb shell pm grant host.exp.exponent android.permission.ACCESS_LOCAL_NETWORK`, then restart
the app. A real phone needs the computer's address on the network. A release build without
an address stops at the start. Expo writes the address into the bundle, so restart Metro after changing it.

## Offline

- Todos that were opened stay in AsyncStorage for 14 days. A new app version starts with an empty cache.
- Changes made offline are visible at once, survive closing the app, and are sent one at a time in the order they were
  made. The banner counts them. A change that the server refuses is taken back, and a toast says which one it was.
- "Clear local data" on the start screen removes all of it, and warns when changes were not sent yet.

`src/runtime/` connects the shared client to the phone: `phone-adapters.ts` holds the phone's adapters for the ports of
`@repo/query` (`fetch`, IDs, storage, connection, app state), and `app-client.ts` is where the client is made with them.
`src/features/todos/` holds the two screens (`todos-screen.tsx`, `todo-screen.tsx`), their `components/`, the list's
address (`models/`) and helpers (`utils/`). The screens call only the feature's `application/` folder: its queries, its
commands and what they do to the cache. How a failed change is named is copy, so it stays in the feature, in
`utils/todo-failures.ts`. The routes in `src/app/todos/` read and check the address, and import the feature only through
its `index.ts`.
The data logic is in `@repo/query`.

## One copy of React and TanStack Query

The web apps use another React version, so the shared packages have their own copies beside them. Two copies in one bundle
break the hooks. Expo picks one `react`, and `metro.config.js` does the same for `@tanstack/react-query`. To check, export
with `npx expo export --platform android --source-maps --no-bytecode --output-dir <folder>` and look for the package's
paths in the source map: there must be one.

## The gallery

| Where                                                              | What it holds                                                                                   |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| `src/app/showcase/`                                                | The routes: they read the address and render a screen from the feature's `index.ts`             |
| `src/features/showcase/showcase-*-screen.tsx`                      | The index, a component's screen, its docs, and the screen for a slug the showcase does not have |
| `src/features/showcase/components/`, `hooks/`, `utils/`            | The screens' pieces, their hooks (loading, copying) and pure helpers (Markdown, links, search)  |
| `src/features/showcase/examples/`                                  | One folder per component: examples, `features.json`, `guidelines.json`, prose                   |
| `src/features/showcase/generated/`                                 | Written by `@repo/showcase-generator`. Do not edit                                              |
| `src/features/showcase/showcase-{api,code,content,feature}.ts`     | The shapes the generated modules import as `../../showcase-*`, so they stay at the root         |
| `src/features/showcase/showcase-catalog.ts`, `showcase-loaders.ts` | The catalog, and the loaders of the generated modules                                           |

After changing an example, its manifests or prose, or a kit component's props:

```bash
pnpm --filter @repo/mobile showcase
```

A test in `packages/showcase-generator` fails when the committed modules are out of date. A new kit component must be in
`showcase-catalog.ts` (or listed there as not shown).

## Checks

- `pnpm --filter @repo/mobile test`: jest-expo (Vitest cannot load React Native's sources). The showcase tests render
  every example and use its controls.
- Each test sits in a `__tests__/` folder beside the code it tests (rule 11), such as
  `src/features/showcase/examples/chart/__tests__/` or `src/runtime/__tests__/`. Expo Router bundles every file in
  `src/app`, so the routes' tests mirror it in `src/__tests__/app/` instead. The setup's fakes and the shared harnesses
  (`render-app.ts`, `fake-phone.ts`, the showcase's sweep and play-outs) stay in `test/`.
- `pnpm coverage` at the root also writes this app's Jest report, held to the same baseline as the Vitest one.
- `npx expo export --platform android` checks that the app bundles. Device behaviour is checked by hand.
