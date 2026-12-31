# @repo/admin

The admin app: TanStack Start, rendered on the server, on port 3001. It holds the web component showcase
(`/components`), the admin todos, and the admin's sign-in and account screens of #26 and #31. The showcase's own
README is [src/features/showcase](src/features/showcase/README.md).

```sh
pnpm turbo run dev --filter=@repo/admin
pnpm --filter @repo/admin test       # jsdom
pnpm --filter @repo/admin test:ssr   # requests every route from the built app; build first
```

| Variable        | Purpose                                                                             | Required           |
| --------------- | ----------------------------------------------------------------------------------- | ------------------ |
| `API_URL`       | Where the server finds the API. Browsers call `/api` on this app                    | No (local default) |
| `VITE_SITE_URL` | The public address, for the sitemap and the `/api` origin check. Read at build time | No (local default) |
| `ADMIN_API_KEY` | Opens the API's admin endpoints; the same value as the API's. Server only           | In production      |

## Sign in and the account

UI only until #41 connects the API: the gateway is the unconnected one, so nobody is signed in, every form says
"Sign-in is not connected yet.", and only the showcase and the sign-in pages open
([ADR-0026](../../docs/decisions/ADR-0026-auth-screens-ui-only.md)). The forms are `@repo/auth/web`'s, with admin
copy on the brand panel. There is no register page: admins are invited or
seeded. Roles are `user` and `admin`.

| Path                                                              | Who may open it         | Page                                                                                                                      |
| ----------------------------------------------------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `/components`, `/components/*`                                    | Anyone                  | The showcase. Copying code needs an admin: anyone else sees "Sign in to copy", which comes back to the same page          |
| `/`, `/todos`, `/account`, `/account/security`                    | An admin                | Home (with "Your account"), the todos, profile, security (password, two-factor, passkeys, sign out everywhere). No delete |
| `/auth/login`, `/auth/2fa`, `/auth/forgot-password`               | Anyone but an admin     | Sign in, two-factor, recovery. `/auth` opens `/auth/login`                                                                |
| `/auth/reset-password`, `/auth/magic-link`, `/auth/accept-invite` | Anyone                  | Opened from an email                                                                                                      |
| `/auth/no-access`                                                 | Signed in, not an admin | "This account has no admin access", with Sign out                                                                         |

- **Guards** (`features/auth/utils/guards.ts`). The root route's `beforeLoad` reads the session. `requireAdmin` sends a
  signed-out visitor to `/auth/login?returnTo=<the page>`, and a signed-in non-admin to `/auth/no-access?returnTo=…`.
  On the server each is a 307. `requireNoAdmin` sends an admin from the sign-in pages to `returnTo`, or `/`; a non-admin
  may stay, to sign in with another account.
- **Who may open what** is decided in `features/auth/application/access.ts`. Its `PAGE_ACCESS` lists every route; a test
  walks the router and fails for a route that is missing.
- **returnTo** is followed only when `ReturnToSchema` accepts it.
- **The profile's email address is read-only.** Admin has no page to open the link a new address is sent to, so the
  form shows the address with "Ask another admin to change the address you sign in with." and a save changes the name
  only (`ProfileForm`'s `emailReadOnly`).
- **The invitation.** `/auth/accept-invite?token=` reads the invitation in its loader, so the server renders it whole,
  valid or expired. When the invitation cannot be looked up, as until #41, it says "This invitation could not be
  opened" and offers Try again.
- **A sign-in link opened while signed in asks first**
  ([ADR-0025](../../docs/decisions/ADR-0025-links-and-redirects-from-outside.md)).
- **A page that fails to load,** such as when the sign-in service does not answer, shows `components/shared/error-page.tsx`
  in its place: plain words, never the error's own message, "Try again" and a link home.
- **No admin page is indexed** ([ADR-0023](../../docs/decisions/ADR-0023-admin-noindex.md)): a robots tag on every page,
  `X-Robots-Tag` on every answer (`src/server.ts`), and an empty sitemap. `robots.txt` still lets crawlers in, so that
  they see the `noindex`.
- **The `/api` proxy adds the admin key to every request it forwards,** signed in or not
  ([ADR-0017](../../docs/decisions/ADR-0017-admin-key-until-sign-in.md)). Signing in does not protect the admin
  features until #41; keep the admin site off the public internet.

| Where                                                | What                                                                                                                                                                                                                                                                                                                        |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/features/auth/index.ts`                         | The feature's public entry: the screens, the frames, the search schemas, the guards, the queries, the gateway and the copy button. Routes, the root route, the router and the showcase import only this ([ADR-0028](../../docs/decisions/ADR-0028-auth-structure-under-rule-60.md))                                         |
| `src/features/auth/*-screen.tsx`                     | One screen per page: sign in, two-factor, forgot and reset password, magic link, accept invitation, no access, account, account security                                                                                                                                                                                    |
| `src/features/auth/application/`                     | Who may open what, the commands and queries, and where each step leads (an `AuthPlace`); no router                                                                                                                                                                                                                          |
| `src/features/auth/infrastructure/`                  | The only file that names a gateway: the unconnected one, until #41                                                                                                                                                                                                                                                          |
| `src/features/auth/hooks/`                           | `useFollowStep` and `useGoTo` move to a step's place with TanStack Router; `useAccountOutcomes` reads the session again or goes to sign in; `useAuthNotice`                                                                                                                                                                 |
| `src/features/auth/components/`, `models/`, `utils/` | The auth layout with admin copy, the account frame and the showcase's copy button; the search schemas; the route guards                                                                                                                                                                                                     |
| `src/routes/auth/`, `src/routes/account/`            | Thin routes: the search, the guard, the head, the loader, and the screen                                                                                                                                                                                                                                                    |
| `test/auth/`                                         | Route tests, and unit tests under `application/`, `components/`, `hooks/`, `infrastructure/` and `utils/`. `../setup-auth.ts` puts the fake gateway in place; `sessions.ts` makes an admin or user session through it (`signInBrowser`, `sessionCookie`); `infrastructure/auth-gateway.test.tsx` checks the app as it ships |

`src/styles.css` has `@source "../../../packages/auth/src/web";`, without which the forms render unstyled in the build.
