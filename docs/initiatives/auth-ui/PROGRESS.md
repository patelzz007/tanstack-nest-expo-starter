# Auth screens: progress

| 2027-01-01 | U9 | Done | Owner's correction (ADR-0029): `ecff36fa` `InviteSchema.invitedBy` optional, with a failing test first; contracts 239 tests before, 240 after |
| 2027-01-01 | U9 | Done | `f8674c56` the local gateway and `notLinked`: 39 new tests seen failing first (`createLocalAuthGateway is not a function`); `@repo/auth` 296 tests before, 335 after, 100% statements, branches, functions and lines |
| 2027-01-01 | U9 | Done | `d1eca0ca` web wiring: the shipped-wiring test failed 4 of 5 on the unconnected gateway and passes on the local one; web 261 tests before and after (the file's six old tests became six new ones) |
| 2027-01-01 | U9 | Done | `e8d81144` admin wiring: the shipped-wiring test failed 4 of 6 on the unconnected gateway; `invite-unavailable.test.tsx` keeps the unreachable-lookup path covered |
| 2027-01-01 | U9 | Done | `afcf5936` mobile wiring: `local-gateway.test.tsx` and the runtime test failed 5 of 13 on the unconnected gateway and pass on the local one |
| 2027-01-01 | U9 | Done | `3556450e` the unconnected gateway, `AuthNotConnectedError`, `AUTH_MESSAGES.notConnected` and `unavailableMessage` removed; `@repo/auth` 329 tests at 100% |
| 2027-01-01 | U9 | Done | `272e9978` web `test:ssr` signs in through the local gateway's cookie again: 29 tests before, 40 after, on the built server |
| 2027-01-01 | U9 | Done | `efe6e1d5` admin `test:ssr`: 37 tests before, 48 after, on the built server, the no-access page reached with a user-role cookie |

Plan: [IMPLEMENTATION-PLAN.md](IMPLEMENTATION-PLAN.md). Newest entries last. "Agent reports" means the unit's agent ran
the check and reported it; the coordinator did not run it again.

| Date       | Task | Status | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ---------- | ---- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-31 | U0   | Done   | Agent reports: contracts, seo and auth 404 tests in 25 files, 100% coverage in all three; repo lint clean; `pnpm strict` unchanged. Lint bans fired on throwaway files, which were deleted. `@repo/auth`, `/mock` and `/react` resolve under jest-expo with one copy of React                                                                                                                                                                                                                                                                                                                                                                   |
| 2026-12-31 | U1   | Done   | Agent reports: 47 tests over the six components at 100%, axe in light and dark, whole `packages/ui` suite 5054 tests; `showcase --check` current. A throwaway page in Chrome matched the mockups at 1440×900 and 390×844, no horizontal overflow                                                                                                                                                                                                                                                                                                                                                                                                |
| 2026-12-31 | U2   | Done   | Agent reports: ui-native Jest 1725 tests at 100%; mobile typecheck; `showcase --check` current. One unexplained failure in one full run, not seen in the next four. No device run                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 2026-12-31 | U3a  | Done   | Agent reports: `packages/auth` 273 tests, its 13 source files at 100%; screenshots of every form at 1440 and 390, light and dark, in a throwaway Vite page. No VoiceOver run                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 2026-12-31 | U3b  | Done   | Agent reports: 143 tests in `packages/auth/test/web`, its files at 100%, axe on every form and dialog; screenshots at 1440 and 390, light and dark. No VoiceOver run                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 2026-12-31 | U4   | Done   | Agent reports: web 243 jsdom tests at 100%, 37 server-rendering tests on the built server; screenshots at 1440 and 390, light and dark, with no overflow or console errors; a keyboard-only path through sign-in, two-factor and the account, which found focus falling to `<body>` (fixed)                                                                                                                                                                                                                                                                                                                                                     |
| 2026-12-31 | U5   | Done   | Agent reports: admin 5068 tests in 190 files, no admin source file under 100%; `test:ssr` 40 of 40 (one robots tag on every page, the header, no-referrer on token pages, 307s); admin build; screenshots of every page at 1440 and 390, light and dark                                                                                                                                                                                                                                                                                                                                                                                         |
| 2026-12-31 | U6b  | Done   | Agent reports: mobile Jest 2072 tests, its files at 100%; typecheck, lint, format, strict clean. 23 adapter and unlock-state tests against the fakes, 28 unlock tests through `renderRouter`. No device run                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 2026-12-31 | U6a  | Done   | Agent reports: mobile Jest 2083 tests in 72 suites at 100%, no console warnings; every route and step through `renderRouter`. No device run                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 2026-12-31 | R1   | Done   | Independent review: 6 risks, 3 bugs, 2 UX findings, 6 nits; no open redirect, XSS path or account-revealing message found. Every fix but R4 has a test the agent saw fail without it; R4 was shown with probe files. R6 is left to the owner                                                                                                                                                                                                                                                                                                                                                                                                    |
| 2026-12-31 | R1   | Done   | After the fixes, agents report: web 263 tests and 38 server-rendering tests; mobile 2111 tests in 75 suites at 100%; repo lint clean                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 2026-12-31 | E1   | Done   | Two Android emulator passes (API 37, Expo Go). The first found a crash on passkeys (`toSorted` missing in Hermes) and nine smaller bugs, the second confirmed every fix and found the account fields under the keyboard (`e2196a5e`). The second re-checked every mock scenario, returnTo, deep links, the account screens and biometric unlock with an emulated finger. Not checked: the `mobile://` scheme (needs a dev build), iOS, real TalkBack speech, the system prompt's screenshot (a secure window)                                                                                                                                   |
| 2026-12-31 | W1   | Done   | Final browser pass on the built web and admin (headless Chrome): 124 screenshots at 1440 and 390, light and dark; no overflow at 390; no console errors; keyboard path and title focus as designed. It found the admin read-only email looking editable (`6c589279`) and repeated copy on web's signed-in link question (`56a5e0e3`)                                                                                                                                                                                                                                                                                                            |
| 2026-12-31 | U7   | Done   | Plan and progress (`bcec5987`); decision records ADR-0021 to ADR-0025 (`3ce2cb4c`); project profile (`ad2b0089`); READMEs of auth, ui, ui-native, contracts, web (new), admin (new), mobile and the root (`728d05a9`); the docs index, dos and don'ts and the deploy guide (`574abd24`). Each checked with `vp fmt --check` and a relative-link check; `pnpm skills` passed. Brought up to date with the late fixes in a later docs commit; not re-checked against commits after `9597d4d7`                                                                                                                                                     |
| 2026-12-31 | G1   | Done   | `pnpm ci:local` passed on the branch before the push: 12,575 Vitest tests in 965 files, mobile Jest 2128 in 77 suites, ui-native Jest 1730, coverage and strict with no change from the baseline, the builds, server rendering (web 38, admin 44, docs 3) and 34 skills. The pipeline's result is in the pull request                                                                                                                                                                                                                                                                                                                           |
| 2026-12-31 | U8   | Done   | No mock data in the apps (ADR-0026). The implementing agent ran: `vp fmt --check`, `vp lint` and `pnpm typecheck` clean; `pnpm strict` and `pnpm coverage` with no change from the baseline (Vitest 12,550 tests in 959 files, ui-native Jest 1730, mobile Jest 2131 in 78 suites, all at 100%); `pnpm build`; `pnpm test:ssr` web 29, admin 37, docs 3. Lint fired on probe files in every shipped block, which were deleted. No demo password, account or banner text in the web and admin builds; the only `alex@example.com` and `Correct-horse` there are showcase examples. Not run: `pnpm ci:local` as a whole, a device or browser pass |
| 2026-12-31 | O1   | Done   | Owner's answers, typed links: every auth href and returnTo is typed against Expo Router's typed routes (`05389400`): fixed paths keep literal types, a link's `returnTo` passes `isAppPath` against `APP_SCREENS`, which a test holds to `src/app`. The typecheck generates the routes first with `expo customize tsconfig.json` (`c74c80da`), so local runs and CI check the same links. Typed routes found three showcase examples linking to screens that do not exist; fixed (`ca78a053`). Typecheck with the routes: 0 errors (23 before)                                                                                                  |
| 2026-12-31 | O2   | Done   | Owner's answer, unlock after the background (R6): `UnlockState.follow` locks the account as the app goes to the background; iOS's inactive does not; the app's own prompt does not (`b3fa2977`). Four new tests failed with the lock removed. ADR-0024 revised and ADR-0025 confirmed by the owner (`a45a67da`). Not run on a device                                                                                                                                                                                                                                                                                                            |
| 2026-12-31 | M1   | Done   | Merged #49 (rule 60, its checks, the restructured todos) twice: `aa6bf111`, then `afdf1d03` for its lint-report and server tests. Conflicts kept both sides; #50's lint blocks became `restrictImports` sets, with a row for each in the lint-boundaries test                                                                                                                                                                                                                                                                                                                                                                                   |
| 2026-12-31 | S1   | Done   | Rule 60 restructure: web `e84c6d35`, mobile `92afdcc8`, admin `a50f0a0e` (ADR-0028). `pnpm architecture` passes; see the pull request for the numbers of the checks run on it                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 2026-12-31 | T1   | Done   | Rule 11, mobile and `@repo/auth`: the tests move into `__tests__/` beside the code, the support files stay in `test/` (`2a8e72b7`, `63f108d1`). Agent reports: `@repo/auth` 296 tests in 31 files before and after, at 100%; mobile Jest 1,874 tests in 56 suites after the merge of #49, which left the 22 auth suites outside its `testMatch`, and 2,131 in 78 after, at 100%. Mobile typecheck, lint, format, `showcase --check`, `pnpm strict` unchanged; `pnpm architecture` names none of these files                                                                                                                                     |
| 2026-12-31 | T2   | Done   | Rule 11, web, admin and `@repo/ui`: tests into `__tests__/` beside the code, router tests into `src/__tests__/routes/`, support files stay in `test/` (`45b69d90`, `312a3df4`, `43143f6f`). The #49 merge had swapped web's and admin's hydration and server-entry tests; fixed (`bf02c175`). Agent reports, before = after: web 261 tests in 29 files, admin 5,074 in 190, ui 5,054 in 537, all passing. Typecheck, lint, format, `pnpm strict` unchanged; builds leave `routeTree.gen.ts` as is; `test:ssr` web 29, admin 37; `pnpm architecture` names none of these files                                                                   |
| 2027-01-01 | U9   | Done   | Owner's correction (ADR-0029): `ecff36fa` `InviteSchema.invitedBy` optional, with a failing test first; contracts 239 tests before, 240 after                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 2027-01-01 | U9   | Done   | `f8674c56` the local gateway and `notLinked`: 39 new tests seen failing first (`createLocalAuthGateway is not a function`); `@repo/auth` 296 tests before, 335 after, 100% statements, branches, functions and lines                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 2027-01-01 | U9   | Done   | `d1eca0ca` web wiring: the shipped-wiring test failed 4 of 5 on the unconnected gateway and passes on the local one; web 261 tests before and after (the file's six old tests became six new ones)                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 2027-01-01 | U9   | Done   | `e8d81144` admin wiring: the shipped-wiring test failed 4 of 6 on the unconnected gateway; `invite-unavailable.test.tsx` keeps the unreachable-lookup path covered                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 2027-01-01 | U9   | Done   | `afcf5936` mobile wiring: `local-gateway.test.tsx` and the runtime test failed 5 of 13 on the unconnected gateway and pass on the local one                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 2027-01-01 | U9   | Done   | `3556450e` the unconnected gateway, `AuthNotConnectedError`, `AUTH_MESSAGES.notConnected` and `unavailableMessage` removed; `@repo/auth` 329 tests at 100%                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 2027-01-01 | U9   | Done   | `272e9978` web `test:ssr` signs in through the local gateway's cookie again: 29 tests before, 40 after, on the built server                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 2027-01-01 | U9   | Done   | `efe6e1d5` admin `test:ssr`: 37 tests before, 48 after, on the built server, the no-access page reached with a user-role cookie                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

## Commits

The subjects as they are on `task/auth-ui` after the rebase onto `task/tanstack-query`.

### U0 Foundation

- `efc4dac6` feat(contracts): auth schemas and the password rules (#27)
- `d63f747b` feat(seo): let a page ask not to be indexed (#31)
- `4d5a4d5e` feat(auth): add @repo/auth with the gateway ports, outcomes and session store (#27)
- `a12fe7e1` feat(auth): a mock gateway with named scenarios and stateless tokens (#27)
- `37c68353` feat(auth): next steps, messages, return-to and password strength (#27)
- `b7b7cfc8` feat(auth): the six providers with their brand marks (#29)
- `f176af0b` feat(auth): React context for the gateway, and the web cookie session store (#27)
- `0ccf2426` build: depend on @repo/auth in web, admin and mobile (#26)

Deviations: `SignedOutError`, and the `signIn` and `linkExpired` steps, beyond the plan's list. `createSessionState` takes
the `SessionReader`, so the snapshot follows the gateway rather than raw storage. `limited@` and `offline@` act on every
form that takes an email. Turning two-factor off asks for a current code, not the password. The first commit has no
body: an amend that went wrong was undone.

### U1 Web kit

- `bffd37f4` feat(ui): brand mark from the token facets, bare or on the brand tile (#28)
- `c720ac46` feat(ui): auth layout with the brand panel beside the form (#28)
- `ba86a81a` feat(ui): provider logo drawn from plain glyph data (#29)
- `f70da6be` feat(ui): provider buttons, labelled and two per row (#29)
- `06c1c04f` feat(ui): theme toggle button named for the theme it moves to (#28)
- `c260b44f` feat(ui): password field with its label, description and error wired (#28)
- `b3a558c9` fix(ui): let the brand panel run the full height beside a long form (#28)

Deviations: logo and buttons are two commits, not one. `password-field` was built, as the plan allowed. Each component
is listed in admin's `NOT_SHOWN_MODULES`, so the showcase check passes.

### U2 Native kit

- `0cbad3d1` feat(ui-native): brand mark from the token facets, as the header tile or bare (#32)
- `394ef9bb` feat(ui-native): auth sheet, a brand header over a rounded sheet that keeps fields above the keyboard (#32)
- `ab57741e` feat(ui-native): provider logo drawn from plain glyph data (#32)
- `7048f1dd` feat(ui-native): provider buttons, labelled and two per row (#32)

Deviations: logo and buttons are two commits. The header and the sheet scroll together in `KeyboardAwareScrollView`. The
tile is flat, without a gradient. Each component is listed in the mobile `NOT_SHOWN_MODULES`.

### U3a Web sign-in forms

- `2bfce38e` feat(auth/web): focus and server messages shared by the auth forms (#28)
- `17a9241f` build(auth): depend on lucide-react for the forms' icons, as the UI kit does (#28)
- `e3d96e43` feat(auth/web): a labelled text field with its hint and error (#28)
- `0e6f4e67` feat(auth/web): sign-in form with link, passkey and providers (#28 #29)
- `5c145ef1` feat(auth/web): a new-password field with the strength meter (#28)
- `0c9b8b94` feat(auth/web): register form with terms and meter (#28)
- `92469b62` feat(auth/web): forgot and reset password (#28)
- `5fff68a0` feat(auth/web): verify email and magic link panels (#28)
- `91637bd0` feat(auth/web): two-factor with backup code (#29)
- `519e6604` feat(auth/web): accept invitation (#31)
- `ed2e28c6` feat(auth/web): demo note (#27)
- `7543cb64` fix(auth/web): leave the meter out until a password meets a rule (#28)
- `6e8a0210` fix(auth/web): space the sign-in family's fields as the mockups do (#28)

Deviations: two generic panels in place of a verify-email and a magic-link panel. Shared `text-field`,
`new-password-field`, `form-feedback` and `auth-command` files. Default copy in each form file (`X_COPY`), not in the
core. Email inputs are `type="text" inputMode="email"`, so the browser's own popup does not replace our messages. A full
code does not send itself (WCAG 3.2.2). `lucide-react` was added by the coordinator.

### U3b Web account forms

- `561dc154` feat(auth/web): profile form (#30)
- `ff03ae99` refactor(auth/web): the profile form uses the shared text field (#30)
- `0d7a9eb7` feat(auth/web): change password (#30)
- `07fd264a` refactor(auth/web): change password uses the shared new-password field (#30)
- `131f9163` feat(auth/web): two-factor setup (#30)
- `3edb1a86` feat(auth/web): passkeys (#30)
- `c7672279` feat(auth/web): sign out everywhere and delete account (#30)
- `d6752504` fix(auth/web): start-align the account dialogs and give their contents the full width (#30)
- `ab4066aa` fix(auth/web): let an empty status line take no extra space in two-factor (#30)

Deviations: `backup-codes-panel.tsx` and `account-parts.tsx` are files of their own. The plan's last commit became two
layout fixes after a check in Chrome.

### U4 Web app

- `5d3729e7` build(lint): let the auth feature's application layer import only what it needs (#26)
- `27008f59` feat(web): mock session cookie and the gateway in router context (#28)
- `82dc5c91` feat(web): guard pages, return to them after sign-in, sitemap without /todos (#28)
- `b3349df1` feat(web): theme provider and auth layout (#28)
- `b9ff2622` feat(web): terms and privacy placeholders (#28)
- `38f67b56` feat(web): sign-in and register (#28)
- `9f36e2ee` feat(web): recovery, verification and magic link (#28)
- `d4942703` feat(web): two-factor sign-in with a backup code (#28 #29)
- `43880f1c` feat(web): demo notes under the sign-in forms (#27 #28)
- `ea6994f1` feat(web): account screens, and a Sign in or Account link on home (#28 #30)
- `ee562e5e` fix(web): move focus to the title of each auth page as it opens (#28)

Deviations: terms and privacy came before sign-in, so the register links worked from the start. `/auth` redirects to
`/auth/login`. Guards on each page, not on the `/auth` layout. Navigation comes in through `AuthNavigator` and
`AccountNavigator` ports. Buttons that open a page are links. The terms and privacy links in register open a new tab.

### U5 Admin

- `a37e12b1` feat(admin): noindex every page and empty the sitemap (#31)
- `050be0d8` feat(admin): mock session, guards with return-to, non-admins refused (#31)
- `bc14e78d` feat(admin): theme provider and auth layout with admin copy (#28 #31)
- `9f6fd8d9` feat(admin): sign-in, two-factor, recovery and magic link (#28 #29 #31)
- `1060c988` feat(admin): accept an invitation (#31)
- `d67682e8` feat(admin): copying showcase code asks for sign-in (#31)
- `2d5f1670` fix(admin): buttons that open a page are links to screen readers (#31)
- `7a81bbe1` feat(admin): account screens (#30 #31)

Deviations: admin keeps all six providers, as the mockup shows; they sign in as a non-admin, who is refused. Non-admins
go to `/auth/no-access?returnTo=`. Three cases the mock cannot produce are tested by wrapping `startAuthGateway`.

### U6b Mobile runtime

- `c6bff931` build(mobile): add expo-secure-store and expo-local-authentication (#32)
- `6ed7d86e` feat(mobile): session in secure storage behind the session port (#32)
- `08f3f37c` feat(mobile): give the auth screens the shared messages (#32)
- `efe2b0cd` feat(mobile): account screens behind a guard with return-to (#30)
- `54ba4412` feat(mobile): biometric unlock and its setting (#32)

Deviations: `expo install` failed (ENOEXEC from the pnpm shim), so the versions Expo picked were added with
`pnpm --filter @repo/mobile add`. Account screens live in `src/features/auth/account/`. One context of its own, not
`AuthGatewayProvider`. The StrictMode guard on the unlock prompt was removed: router tests could not reach it.

### U6a Mobile auth screens

- `70a16bc2` feat(mobile): form feedback and one-at-a-time commands for the auth forms (#32)
- `25617b9b` feat(mobile): sign in, under an auth layout that sends signed-in visitors on (#32)
- `40a4ef20` feat(mobile): register, with the strength meter and the terms (#32)
- `5b9dc776` feat(mobile): a Sign in or Account button on the home screen (#32)
- `943f5642` feat(mobile): forgot and reset password (#32)
- `0488be4c` feat(mobile): verify email and sign in with an emailed link (#32)
- `709dc44a` feat(mobile): two-factor with a backup code (#32)

Deviations: seven commits in place of three. The auth layout leaves link screens with a `token` alone, as web does.
No message is read from the address. "Open email app" is dropped. A provider's redirect opens with React Native's
`Linking.openURL` until #37.

### R1 Review fixes

- `4f2f473c` feat(auth/web): a demo banner that stays on screen while the mock signs in (#27)
- `b4d85f89` fix(auth): follow a provider's redirect only to an https page (#29)
- `6ce0a3c4` docs(auth): say exactly where lint keeps the mock out (#27)
- `faf382ee` fix(auth/web): ask before an emailed link replaces the account signed in (#28)
- `47b19699` fix(web): move focus to an auth page's title only after a move without a page load (#28)
- `ebd8f478` fix(auth/web): list the password rules from the start, unmet until met (#27)
- `8ac58949` fix(mobile): colour the password meter by its level, as web does (#32)
- `0f260cec` fix(auth/web): hold the switch between codes while one is being checked (#27)
- `99fbd27a` build(lint): keep the auth gateway's React context and the router's gateway out of screens and routes (#26)
- `1d210ce3` fix(web): no year in the brand panel's footer (#28)
- `457aeccd` fix(mobile): show a failed unlock when the sensor breaks down (#32)
- `573f0ffa` fix(web): the two-factor page sends no referrer, as its challenge is in the address (#28)
- `1b5603d8` feat(mobile): a demo notice on every auth screen (#32)
- `b2ab02f5` fix(web): the demo link after registering names the account as typed (#27 #28)
- `28ba02d4` refactor(admin): the invitation page reads the gateway only through the application layer (#31)
- `5f2a1971` fix(admin): no year in the brand panel's footer (#31)
- `c36d585d` feat(web): a demo banner above every auth and account page while the mock signs in (#27 #28)
- `a0079d8f` fix(admin): move focus to an auth page's title only after a move without a page load (#31)
- `fd6a13a5` fix(mobile): check the delete-account password against its schema, once (#30)
- `4393f12f` fix(web): ask before an emailed link signs in over the account signed in (#28)
- `dba80e7a` fix(mobile): ask before an emailed link swaps the signed-in account (#32)
- `dd5ee1d8` feat(mobile): the rules of a new password, shown from the first render (#32)
- `92b137eb` feat(admin): a demo banner above every auth and account page while the mock signs in (#27 #31)
- `a45f7b62` fix(mobile): show the password rules on the account's change-password field from the start (#30)
- `f119cae5` feat(mobile): list the password rules from the first render on register and reset (#32)
- `48af8645` fix(admin): ask someone signed in before a sign-in link switches accounts (#28 #31)
- `6b6fd5d1` build(lint): keep the router's gateway out of admin's screens and routes too (#26 #31)
- `a431d5f4` feat(mobile): the demo notice on every account screen (#30)

Deviations: the web and admin link pages ask even when the link is for the account already signed in. The mobile demo
notice is not a kit `Alert`, whose live region broke the "sent it again" checks. Mobile's auth layout now also leaves
the moves to a link screen it let a signed-in person stay on, which fixed a two-factor link landing home.

### Late fixes

- `c69f162d` fix(auth): list passkeys without toSorted, which Expo Go's Hermes lacks (#30)
- `9f0c3d66` fix(mobile): the keyboard's Next moves to the next account field (#30)
- `d140d14a` build(lint): refuse toSorted, toReversed and toSpliced in code the phone runs (#30)
- `8156b604` fix(ui-native): keep room above the auth header's mark below the status bar (#32)
- `51ca28d8` fix(web): an auth page's title takes the focus again when the page changes its state in place (#28)
- `33dc1556` fix(ui-native): lift a dialog's card above the keyboard (#32)
- `5a71ab47` feat(web): a plain error page with Try again for any page that fails to load (#28)
- `550e588b` fix(ui-native): let screen readers reach the code input (#32)
- `49b6af17` fix(ui-native): say the password strength once to screen readers (#32)
- `ed0d655e` fix(ui-native): keep the code input's caret at the end (#32)
- `1719d81c` fix(mobile): put two-factor's On or Off on its own line under the title (#30)
- `b12384b5` fix(admin): a page that changes its state in place moves focus to the new title (#31)
- `aa60aedd` fix(ui-native): draw the code cells' error border (#32)
- `25592083` fix(mobile): lead a wrong address back to sign in after an unverified sign-in (#32)
- `7fd1a587` feat(admin): a page that cannot be loaded says so and offers to try again (#31)
- `0e659376` feat(auth): the profile form can show the email address read-only (#30 #31)
- `a499f251` fix(mobile): leave no sign-in screen behind after signing in (#32)
- `7207d96f` fix(admin): the profile shows the email address read-only, since admin opens no address links (#31)
- `81007e4f` fix(mobile): give the status bar the theme's icons back after the auth screens (#32)
- `3ef97091` fix(admin): the expired-invitation page keeps the page to return to on its way to sign in (#31)
- `978a42cb` test(admin): the showcase tests sign out after each test, even one that fails (#31)
- `0bfc9c61` test(admin): the guards hold for addresses with a trailing slash (#31)
- `f6267682` test(admin): the account pages redirect on the server when signed out or not an admin (#31)
- `5365dbba` test(admin): a sign-in link is still unopened, and the admin still signed in, past the mock's delay (#31)
- `c8667221` fix(ui-native): draw the code input at next to no opacity, not with transparent text (#32)
- `9597d4d7` fix(ui-native): ask for light status bar icons only when the auth header is under the bar (#32)
- `56a5e0e3` fix(web): ask plainly which account an emailed link should use, as admin does (#28)
- `6c589279` fix(auth): a read-only email address looks read-only, muted and without a caret (#30 #31)
- `e2196a5e` fix(mobile): scroll the focused account field above the keyboard (#30)

Found by the two Android emulator passes, the admin review and the final browser pass.

### U8 UI only, no mock data

The owner asked for the auth screens as UI only, with no mock data
([ADR-0026](../../decisions/ADR-0026-auth-screens-ui-only.md)).

- `9d279a8b` feat(auth): an unconnected gateway that says sign-in is not connected yet (#27)
- `b4b30020` feat(web): sign in through the unconnected gateway, with no demo banner or notes (#28)
- `0663dbed` feat(admin): sign in through the unconnected gateway, with no demo banner or notes (#31)
- `a9dc09ec` feat(mobile): sign in through the unconnected gateway, with no demo banner or notes (#32)
- `4fd257b9` refactor(auth): keep the fake gateway for tests only, as @repo/auth/testing (#27)
- `7a9fe1ff` build(lint): keep @repo/auth/testing out of every app and package that ships (#27)
- The docs commit that records it: ADR-0026, the plan, this log, the READMEs and the project profile (#26)

Deviations: admin's invitation page gained an "unavailable" state with Try again, since looking an invitation up
needs the server. The register screen no longer carries the typed name to verify-email: only the demo's link used it.
The cookie and secure session stores stay, unwired, for #41.

### M1 and S1 Rule 60

The v14 rulebook's rule 60, merged in from #49, and the auth features restructured to it
([ADR-0028](../../decisions/ADR-0028-auth-structure-under-rule-60.md)).

- `aa6bf111` Merge task/tanstack-query into task/auth-ui: rule 60, its checks and the restructured todos (#20 #26)
- `afdf1d03` Merge task/tanstack-query into task/auth-ui: the generated feature's lint report and the code block's server test
- `c18c5a23` fix(admin): name the dialog examples' schema so that it does not copy the contract
- `3b3cf397` feat(quality-gates): let one entry of a package run on fewer platforms (rule 60 check 10)
- `34342d97` build(auth): declare where @repo/auth runs, and keep the DOM in its web forms (rule 60)
- `00893744` fix(quality-gates): import the phone's screen frame from components/layouts in a generated feature
- `0f564f3f` test(auth): give the fake gateway its own test password (#27)
- `01876d1d` refactor: put the auth screens' app-wide components in components/layouts and components/shared (rule 60)
- `e84c6d35` refactor(web): give the auth feature a public entry, screens and rule 60's folders, without the navigator ports (#28 #27)
- `92afdcc8` refactor(mobile): give the auth feature a public entry and rule 60's folders (#32)
- `a50f0a0e` the admin app's restructure (#31 #27)
- The docs commit that records it: ADR-0028, ADR-0021, the plan, this log, the READMEs and the project profile (#26)

Deviations: mobile's `useAuthNavigation` is kept whole, since each of its functions does more than call the router
(ADR-0028). The tests stay in `test/`, mirroring the new paths; the owner moves them to `__tests__/` on #49.

### U9 Sign in with whatever is typed

The owner's correction of 2027-01-01: no mock data, but any email and password sign in
([ADR-0029](../../decisions/ADR-0029-local-sign-in-until-41.md)).

- `ecff36fa` feat(contracts): an invitation need not name who sent it (#27)
- `f8674c56` feat(auth): a local gateway that signs in whoever types an email and a password (#27)
- `d1eca0ca` feat(web): sign in with any email and password (#28)
- `e8d81144` feat(admin): sign in with any email and password, as an admin (#31)
- `afcf5936` feat(mobile): sign in with any email and password (#32)
- `3556450e` refactor(auth): remove the unconnected gateway, which no app wires any more (#27)
- `272e9978` test(web): server-render the signed-in pages again (#28)
- `efe6e1d5` test(admin): server-render the signed-in pages again (#31)
- The docs commit that records it: ADR-0029, ADR-0021, ADR-0024 and ADR-0026, the plan, this log, the READMEs, the
  guide and the project profile (#26)

Deviations from the coordinator's defaults, each recorded in ADR-0029: two-factor is asked for at sign-in once the
remembered account turned it on, because the record gives something to decide on; a passkey signs in only when one was
added on this device; the magic-link and verify-email pages' `?email=` is not used, since the gateway sees only the
token; a new email address is saved at once. `notLinked` is a new outcome of the passkey and provider ports.

## Risks and open questions

- **The background relock has not run on a phone yet** ([ADR-0024](../../decisions/ADR-0024-phone-session-and-biometric-unlock.md)):
  unit and screen tests drive `AppState`. Since ADR-0029 anyone can sign in in the running app, so an emulator pass can
  check it now; none has yet.
- **Anyone can sign in to a deployed build with anything until #41,** as an admin in the admin app, and anyone can
  write a session cookie by hand. It protects nothing new: admin's `/api` proxy already adds the admin key for any
  caller ([ADR-0029](../../decisions/ADR-0029-local-sign-in-until-41.md),
  [ADR-0017](../../decisions/ADR-0017-admin-key-until-sign-in.md)). Keep the admin site off the public internet.
- **Lint gaps:** the `context.auth` rule matches only an object named `context`, and the todos' blocks replace the auth
  bans for `features/todos/**` ([ADR-0021](../../decisions/ADR-0021-shared-auth-package.md)).
- **The email address is in the query** of the verify-email and magic-link pages. #41 can look it up on the server.
- **`mobile://` is a custom scheme** any app can claim. Emailed links should use App Links and Universal Links once
  there is a domain (#33, #37).
- **A signed-in admin who resets their own password** lands on `/` without the "password changed" notice, because the
  login page's guard sends them on.
- **Not tested:** iOS, Face ID, VoiceOver and TalkBack.
