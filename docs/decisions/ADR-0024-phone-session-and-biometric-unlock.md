# ADR-0024: On the phone, the session is in secure storage, and biometric unlock is asked once per launch

- **Status:** Accepted (accepted 2026-12-31). One question is open for the owner: see "Open question".
- **Decided by:** Owner: biometric unlock (#26, #32) and the two dependencies, `expo-secure-store` and
  `expo-local-authentication`. Where unlock applies and how often were proposed by the implementing agent in the plan;
  the owner did not choose them separately.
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

| Where unlock applies                      | For                                          | Against                                       |
| ----------------------------------------- | -------------------------------------------- | --------------------------------------------- |
| **The account screens, once per launch**  | The gallery and todos stay open, as #26 asks | An app left in the background stays unlocked  |
| The whole app                             | Simple                                       | Locks the gallery, against #26                |
| Again on every return from the background | Closes the account of a phone left open      | Prompts often; not chosen yet (open question) |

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
- **Where and when.** When the setting is on, `src/app/account/_layout.tsx` sends a launch that is still locked to
  `/auth/unlock?returnTo=<the account screen>`. The unlock screen prompts once as it opens, then offers "Try again",
  "Use your password instead" (signs out on this phone, keeps the setting, and goes to sign in) and "Back to the app".
  A fresh sign-in counts as unlocked, and so does turning the setting on, which takes a successful prompt.
- **The switch** on `/account` turns on only after a successful prompt. While off, it is disabled with the reason
  when no fingerprint or face is set up, or the phone has no sensor; while on, it can always be turned off. Signing out, signing out everywhere and deleting the
  account turn the setting off, because someone else may sign in next.
- `app.json` adds the `expo-local-authentication` plugin with a `faceIDPermission` text, and the `expo-secure-store`
  plugin.

## Open question

**Should unlock be asked again when the app comes back from the background?** Today it is asked once per launch only
(R6). A phone left with the app in the background keeps the account screens open until the app is closed. This is for
the owner to decide.

## Consequences

- **Good:** the session is never in plain text on the phone.
- **Good:** every prompt state has its own screen, tested against `test/expo-local-authentication-fake.ts`.
- **Bad:** see the open question.
- **Not tested:** iOS and Face ID. Face ID needs a development build to use `faceIDPermission`; Expo Go on iOS shows
  its own text.

## Look at this again when

- The owner answers the open question.
- #41 stores the API's token here: it uses the same `SessionStore` port.
