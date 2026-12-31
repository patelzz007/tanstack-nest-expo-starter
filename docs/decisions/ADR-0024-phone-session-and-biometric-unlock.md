# ADR-0024: On the phone, the session is in secure storage, and biometric unlock is asked at launch and after the background

- **Status:** Accepted (accepted 2026-12-31; revised 2026-12-31 with the owner's answer on the background). Until #41
  the secure store holds the session of the local gateway ([ADR-0029](ADR-0029-local-sign-in-until-41.md)), so unlock
  guards a real session in the running app; [ADR-0026](ADR-0026-auth-screens-ui-only.md) had left it empty.
- **Decided by:** Owner: biometric unlock (#26, #32), the two dependencies, `expo-secure-store` and
  `expo-local-authentication`, and asking again after the background (answer to review risk R6). Where unlock applies
  was proposed by the implementing agent in the plan; the owner did not choose it separately.
- **Related:** [ADR-0013](ADR-0013-offline-queue-on-mobile.md), [ADR-0021](ADR-0021-shared-auth-package.md),
  [ADR-0022](ADR-0022-mock-sign-in-until-41.md)
- **Source:** [#32](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/32), the
  [plan](../initiatives/auth-ui/IMPLEMENTATION-PLAN.md) (D5, D7, D9 and review risks R5, R6)

## Context

The phone keeps its data in AsyncStorage ([ADR-0013](ADR-0013-offline-queue-on-mobile.md)), which is plain text. A
session must not be. #26 asks for biometric unlock, and for the component gallery to stay open without an account.

## Options

| Option                                                          | For                                                                     | Against                                                                                 |
| --------------------------------------------------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| **SecureStore for the session; LocalAuthentication for unlock** | Both ship with Expo and in Expo Go; the app controls every prompt state | Two modules, and the unlock state is the app's own                                      |
| SecureStore's `requireAuthentication`                           | One module                                                              | Android drops the key when a fingerprint is added; no say over cancel, lockout or retry |
| `react-native-biometrics`                                       | More control                                                            | Not managed by Expo                                                                     |
| AsyncStorage for the session                                    | Already there                                                           | Plain text                                                                              |

| Where unlock applies    | For                                          | Against                                       |
| ----------------------- | -------------------------------------------- | --------------------------------------------- |
| **The account screens** | The gallery and todos stay open, as #26 asks | Unlock is the app's own state, kept in memory |
| The whole app           | Simple                                       | Locks the gallery, against #26                |

| How often                                                    | For                                               | Against                                                            |
| ------------------------------------------------------------ | ------------------------------------------------- | ------------------------------------------------------------------ |
| **At launch, and again after every visit to the background** | A phone left with the app open does not stay open | Prompts after every switch to another app (owner's call)           |
| Once per launch                                              | Prompts least                                     | An app left in the background keeps the account open               |
| After the background, with a grace period such as 30 s       | Fewer prompts for a quick switch                  | The account stays open for that long; the owner did not ask for it |

## Decision

- **The session** is one value in the iOS keychain or the Android keystore under `auth.session`, through
  `createSecureSessionStore()` in `features/auth/infrastructure/secure-session-store.ts`, behind the `SessionStore` port.
  It is stored with `WHEN_UNLOCKED_THIS_DEVICE_ONLY`, so it is not copied to another phone by a backup. A value that
  cannot be read back is deleted and counts as signed out.
- **The setting** is a second value, `auth.biometric-unlock`, through the same helper.
- **The sensor** is behind a `BiometricAuthenticator` port (`application/biometric-unlock.ts`), filled from
  `expo-local-authentication` in `infrastructure/biometric-authenticator.ts`. `availability()` answers `available`
  (fingerprint, face or iris), `notEnrolled` or `unsupported`; `authenticate()` answers `success`, `cancelled`, `failed`,
  `lockedOut` or `unavailable`. The phone's PIN is accepted (`disableDeviceFallback: false`). A thrown error counts as
  `failed`, so the unlock screen offers "Try again" (R5).
- **Where and when.** When the setting is on, `src/app/account/_layout.tsx` sends a locked account to
  `/auth/unlock?returnTo=<the account screen>`. The account is locked at launch, and again each time the app goes to
  the background: `UnlockState.follow` listens to an `AppPresence` port, filled from React Native's `AppState`
  (`src/runtime/phone-adapters.ts`). It locks as the app leaves rather than when it comes back, so the account is
  never shown again, even for a moment, before the prompt. iOS's "inactive" (the notification centre, Control
  Centre, the Face ID prompt itself) is not the background and does not lock.
- **The unlock screen** prompts once as it opens; when it opened while the app was in the background, it prompts as
  soon as the app is back, because a phone cannot prompt over an app in the background. Then it offers "Try again",
  "Use your password instead" (signs out on this phone, keeps the setting, and goes to sign in) and "Back to the app".
  A fresh sign-in counts as unlocked, and so does turning the setting on, which takes a successful prompt.
- **The app's own prompt** does not lock the account: `UnlockState.whilePrompting` wraps every prompt, because on
  some Android phones the PIN screen sends the app to the background while the person unlocks. Without it, turning
  the setting on could lock the account at the moment it succeeded.
- **The switch** on `/account` turns on only after a successful prompt. While off, it is disabled with the reason
  when no fingerprint or face is set up, or the phone has no sensor; while on, it can always be turned off. Signing out, signing out everywhere and deleting the
  account turn the setting off, because someone else may sign in next.
- `app.json` adds the `expo-local-authentication` plugin with a `faceIDPermission` text, and the `expo-secure-store`
  plugin.

## The owner's answer to the open question

The first version asked once per launch only (R6), and left the question to the owner: should unlock be asked again
when the app comes back from the background? The owner answered yes, on 2026-12-31. There is no grace period: the
owner did not ask for one, and any grace period leaves the account open for that long.

## Consequences

- **Good:** the session is never in plain text on the phone.
- **Good:** every prompt state has its own screen, tested against `test/expo-local-authentication-fake.ts`.
- **Good:** a phone left with the app in the background does not keep the account open.
- **Bad:** switching to another app and back, such as to copy a two-factor code, asks again on the account screens.
- **Not tested on a phone:** the background lock is covered by unit and screen tests that drive `AppState`; it has
  not been run on the emulator yet.
- **Not tested:** iOS and Face ID. Face ID needs a development build to use `faceIDPermission`; Expo Go on iOS shows
  its own text.

## Look at this again when

- People find the prompt after a quick switch to another app too often: a grace period is the option above.
- #41 stores the API's token here: it uses the same `SessionStore` port.
