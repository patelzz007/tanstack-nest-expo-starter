# @repo/auth

What the auth screens of web, admin and mobile share: the gateway ports, the outcomes they answer with, and the session
state. The API's auth endpoints do not exist yet (#33), so a mock implements the gateway until #41 swaps in the real
client behind the same interface.

It is consumed as source, like `@repo/ui`: there is no build step.

## Structure

| Import       | Contains                                                             | Who may import it                  |
| ------------ | -------------------------------------------------------------------- | ---------------------------------- |
| `@repo/auth` | Ports, outcomes, `createSessionState`. No React, DOM or React Native | Every app's auth application layer |

| Path               | Look here for                                                                    |
| ------------------ | -------------------------------------------------------------------------------- |
| `src/ports/`       | The narrow ports: one reader for queries, and one gateway per family of commands |
| `src/outcomes.ts`  | The outcome unions, `AuthUnavailableError` and `SignedOutError`                  |
| `src/application/` | Code that every app runs the same way                                            |

## Key conventions

- **Queries and commands are apart.** `SessionReader` holds the three queries (`getSession`, `getInvite`,
  `listPasskeys`); every other method is a command on a narrower port. `AuthGateway` joins them for injection.
- **Expected failures are outcomes, not exceptions.** A wrong password is `{ kind: "invalidCredentials" }`. Only a
  server that cannot be reached (`AuthUnavailableError`) and a session that ended under a signed-in screen
  (`SignedOutError`) throw.
- **No answer says whether an email is registered.** Registering, a reset link and a magic link all answer
  `emailSent`, and a wrong email and a wrong password are the same `invalidCredentials`.
- **A session store holds one opaque string.** The gateway encodes and validates what is in it.
