# @repo/mobile

The Expo app (expo-router, Uniwind). The start screen shows whether the API is up and leads to two places:

- **Todos** (`/todos`): the demo of `@repo/query` on a phone. It works offline and follows what others change.
- **Component gallery** (`/showcase`): every component of `@repo/ui-native`, family by family, each with a screen of live
  examples, the exact source of each in a copyable code block, Do / Don't pairs, an overview and FAQ, and a docs screen
  with the API reference.

## The API's address

`EXPO_PUBLIC_API_URL`, see `.env.example`. A development build may leave it out: it then looks for the API on port 4000
of the computer that runs the simulator or emulator. That computer is `localhost` to the iOS simulator and
`10.0.2.2` to the Android emulator (the emulator's own `localhost` is the emulator). An emulator with Android API 37
or later may block that until Expo Go is allowed to reach the local network:
`adb shell pm grant host.exp.exponent android.permission.ACCESS_LOCAL_NETWORK`, then restart the app. A real phone
needs the computer's address on the network, or `localhost` after `adb reverse tcp:4000 tcp:4000`. A release build
without an address stops at the start. Expo writes the address into the bundle, so restart Metro after changing it.

An API on another port needs the address spelled out, for example `EXPO_PUBLIC_API_URL=http://10.0.2.2:6401 pnpm
--filter @repo/mobile exec expo start --port 6402` for an API started with `PORT=6401`. The showcase's tables
(DataTable and DataGrid) read every page from that API's `/showcase-datasets`, which sorts, filters and searches them
(#51); without the API they show their error state and a retry.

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

## Sign in and the account

The auth and account screens (#26, #32), UI only until #41 connects the API: the gateway is the local one, so any
email address and any password the form accepts sign in, as that address, and the session is kept in secure storage,
where it outlives a launch and biometric unlock guards it
([ADR-0029](../../docs/decisions/ADR-0029-local-sign-in-until-41.md)). Nothing is checked and no data ships. **A
build lets anyone sign in with anything**; it protects nothing until #41. The home screen shows a Sign in or an Account
button. The gallery and the todos stay open; only the account screens need a session.

| Path                                                                                      | Screen                                                         |
| ----------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `/auth/login`, `/auth/register`                                                           | Sign in (password, emailed link, passkey, providers), register |
| `/auth/forgot-password`, `/auth/reset-password`, `/auth/verify-email`, `/auth/magic-link` | Recovery and emailed links                                     |
| `/auth/2fa`                                                                               | A two-factor code or a backup code                             |
| `/auth/unlock`                                                                            | Biometric unlock                                               |
| `/auth`                                                                                   | Opens `/auth/login` with the same `returnTo`                   |
| `/account`, `/account/password`, `/account/two-factor`, `/account/passkeys`               | Profile, password, two-factor, passkeys                        |

The paths are the web's, so `mobile://auth/login` opens the same screen. https App Links and Universal Links need a
domain (#33, #37).

**Guards and return-to.**

- The account stack (`features/auth/components/account-stack.tsx`) shows a spinner while the stored session is read. Without a session it opens
  `/auth/login?returnTo=<the screen asked for>`; with biometric unlock on and the account locked, it opens
  `/auth/unlock?returnTo=…`. A session that ends under a screen leads to sign-in the same way.
- The auth stack (`features/auth/components/auth-stack.tsx`) sends someone already signed in on to `returnTo`, or home. It leaves `/auth/unlock` alone,
  and a reset, verify or magic-link screen that carries its `token`.
- A `returnTo` is followed only through `returnToOrHome` (`application/access.ts`), which checks it with
  `ReturnToSchema`; anything else goes home. Signing in first removes every other auth screen from the app's stack,
  then goes back to the destination with `router.dismissTo`, so Back never returns to an auth screen.
- An emailed link opened while someone is signed in asks first: Continue, or "Stay signed in as …"
  ([ADR-0025](../../docs/decisions/ADR-0025-links-and-redirects-from-outside.md)).

**The status bar.** `src/components/shared/theme-status-bar.tsx`, mounted once in `src/app/_layout.tsx`, asks for dark icons
on a light theme and light ones on a dark theme. It is the root entry of React Native's status bar stack: an auth
screen's dark header asks for light icons while it is shown, only when the header sits under the bar, and the theme's
come back once it is gone.

**Biometric unlock** ([ADR-0024](../../docs/decisions/ADR-0024-phone-session-and-biometric-unlock.md)):

1. The person turns it on with the switch on `/account`. It turns on only after a successful prompt. While off, it is
   disabled, with the reason, when the phone has no sensor or nothing enrolled.
2. At each launch, and each time the app goes to the background, the account locks. The next account screen goes to
   `/auth/unlock`, which prompts once, as soon as the app is in the foreground. A fresh sign-in counts as unlocked. The
   app's own prompt does not lock it, since an Android PIN screen can send the app to the background.
3. On success the screen asked for opens. After a cancel, a mismatch or a lockout it offers "Try again", "Use your
   password instead" (signs out on this phone and opens sign-in) and "Back to the app". When the phone cannot prompt
   at all, "Try again" is left out.
4. Signing out, signing out everywhere and deleting the account turn it off.

**Secure storage keys**, through `expo-secure-store` with `WHEN_UNLOCKED_THIS_DEVICE_ONLY`:

| Key                     | Holds                                                                       |
| ----------------------- | --------------------------------------------------------------------------- |
| `auth.session`          | The session record, as the gateway writes it: the local gateway's until #41 |
| `auth.biometric-unlock` | `on` while biometric unlock is on; deleted when it is turned off            |

**Where things are.** `src/features/auth/application/` holds what the screens call: the runtime's context
(`auth-runtime-provider.tsx`), the queries (`useSession`, `useUnlock` and the rest), the commands, the paths and the
unlock state. `src/features/auth/infrastructure/` is the only place that names a gateway or an Expo module:
`auth-runtime.ts` builds the runtime once per launch, with the local gateway over the secure store; `secure-session-store.ts` and
`biometric-authenticator.ts` are the adapters. Screens are `features/auth/*-screen.tsx`, the account's among them; their parts
are in `components/` (the forms, the frame, the auth and account stacks), `hooks/` (`useAuthNavigation`, the form
feedback, the command runner) and `models/` (the screens' params). Routes, the root layout and the home screen import
only `features/auth/index.ts`, and the route files only re-export from it
([ADR-0028](../../docs/decisions/ADR-0028-auth-structure-under-rule-60.md)). Lint keeps `@repo/auth/react` out of the screens, `@repo/auth/testing` out of all
of `src`, and `@repo/auth/web` out of the app.

**Tests.** `jest.setup.ts` puts the tests' fake gateway (`test/auth/fake-gateway.ts`, over the secure session store)
in place of the local one, with a 100 ms delay so that the screens' pending states show;
`src/features/auth/__tests__/local-gateway.test.tsx` unmocks it to check the app as it ships. It also replaces both Expo
modules with fakes, reset before every test:

| Fake                                     | A test can                                                                                                                                                                                                      |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `test/expo-secure-store-fake.ts`         | `store` and read back (`stored`) a value, make the next call fail (`failNext`), read every call's options (`calls`)                                                                                             |
| `test/expo-local-authentication-fake.ts` | Set what the phone has (`setHardware`), say how the next prompts end (`answerNext`), read the prompts (`prompts`). It starts as a phone with an enrolled fingerprint; a prompt nobody answered for is cancelled |

`test/auth/runtime-capture.ts` replaces the runtime with one whose fake answers at once (`capturingRuntimeModule()`),
so a test can sign in before the app opens (`signInBeforeLaunch()`) or reach the gateway (`currentRuntime()`).
`test/auth/auth-harness.tsx` renders a hook inside the runtime (`renderAuthHook`, `instantRuntime`). On an Android
emulator, `adb -e emu finger touch 1` answers a fingerprint prompt.

**Typed routes.** `app.json` turns on `experiments.typedRoutes`, and every link is typed. `pnpm --filter @repo/mobile
typecheck` first writes `.expo/types` with `expo customize tsconfig.json` (`routes:types`, offline, about a second), so
local runs and CI check the same links. A fixed path keeps its literal type; a path from outside, such as a link's
`returnTo`, becomes an `AppPath` only after `isAppPath` matched it to `APP_SCREENS` in
`features/auth/application/access.ts`. Its test, in `application/__tests__/access.test.ts`, holds that list to the files
under `src/app`.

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
  `src/app`, so the routes' tests mirror it in `src/__tests__/app/` instead, such as the emailed links' test in
  `src/__tests__/app/auth/`. The auth screens' tests sit beside the screens, in `src/features/auth/__tests__/`. The
  setup's fakes and the shared harnesses (`render-app.ts`, `fake-phone.ts`, `auth/auth-screens.tsx`,
  `auth/auth-harness.tsx`, `auth/runtime-capture.ts`, `auth/fake-gateway.ts`, the showcase's sweep and play-outs) stay
  in `test/`.
- `pnpm coverage` at the root also writes this app's Jest report, held to the same baseline as the Vitest one.
- `npx expo export --platform android` checks that the app bundles. Device behaviour is checked by hand.
