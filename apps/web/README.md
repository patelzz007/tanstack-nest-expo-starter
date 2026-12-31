# @repo/web

The public web app: TanStack Start, rendered on the server, on port 3000. It shows the todos demo of `@repo/query`
(`/todos`) and the auth and account screens of #26.

```sh
pnpm turbo run dev --filter=@repo/web
pnpm --filter @repo/web test       # jsdom
pnpm --filter @repo/web test:ssr   # requests every route from the built app; build first
```

| Variable        | Purpose                                                                                              | Required           |
| --------------- | ---------------------------------------------------------------------------------------------------- | ------------------ |
| `API_URL`       | Where the server finds the API. Browsers call `/api` on this app                                     | No (local default) |
| `VITE_SITE_URL` | The public address, for canonical links, the sitemap and the `/api` origin check. Read at build time | No (local default) |

How a screen reads and changes data: [Use the API in a screen](../../docs/guides/use-the-api.md).

## Sign in and the account

UI only until #41 connects the API: the gateway is the local one, so any email address and any password the form
accepts sign in, as that address, and the session is kept in this app's `web_session` cookie, which the server reads
for each request ([ADR-0029](../../docs/decisions/ADR-0029-local-sign-in-until-41.md)). Nothing is checked and no
data ships: everything the account pages show was typed here. **A deployed build lets anyone sign in with anything**;
it protects nothing until #41. The forms are `@repo/auth/web`'s; this app gives them headings, the layout and where
each step leads ([ADR-0021](../../docs/decisions/ADR-0021-shared-auth-package.md)).

| Path                                                                  | Who may open it | Page                                                                               |
| --------------------------------------------------------------------- | --------------- | ---------------------------------------------------------------------------------- |
| `/`, `/terms`, `/privacy`                                             | Anyone          | Home (Sign in or Account link), terms and privacy placeholders                     |
| `/todos`, `/account`, `/account/security`                             | Signed in       | The todos; profile and delete; password, two-factor, passkeys, sign out everywhere |
| `/auth/login`, `/auth/register`, `/auth/forgot-password`, `/auth/2fa` | Signed out      | Sign in, register, recovery, two-factor. `/auth` opens `/auth/login`               |
| `/auth/reset-password`, `/auth/verify-email`, `/auth/magic-link`      | Anyone          | Opened from an email: the link says who it is for                                  |

- **Guards.** The root route's `beforeLoad` reads the session, on the server and again in the browser. A page that needs
  a session puts `requireSignedIn` or `requireAccount` (`features/auth/utils/route-guards.ts`) in its `beforeLoad`; a signed-out
  visitor is redirected to `/auth/login?returnTo=<the page>`, a 307 on the server. `requireSignedOut` sends someone
  signed in from the sign-in pages to `returnTo`, or home. `/auth/2fa` without a challenge goes back to sign in.
- **Who may open what** is decided in `features/auth/application/access.ts`. Its `PAGE_ACCESS` lists every route; a test
  walks the router and fails for a route that is missing or guarded otherwise.
- **returnTo** is followed only when `ReturnToSchema` accepts it: a path on this site, not under `/auth`. Anything else
  leads home.
- **An emailed link opened while signed in asks first**
  ([ADR-0025](../../docs/decisions/ADR-0025-links-and-redirects-from-outside.md)).
- **Search engines.** The auth, account, terms and privacy pages are `noindex`; the sitemap lists `/` only. Pages whose
  address holds a token send no referrer.
- **A page that fails to load,** such as when the sign-in service cannot be reached, shows `components/shared/error-page.tsx`
  in its place: plain words, never the error's own message, "Try again" and a link home.
- **Focus.** An auth page's title takes the focus after a move without a page load, and when the page changes its state
  in place; never on the first, server-rendered load, and never from a field in use.

| Where                                                | What                                                                                                                                                                                                                                                                                |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/features/auth/index.ts`                         | The feature's public entry: the screens, the frames, the search schemas, the guards, the queries and the gateway. Routes, the root route and the router import only this ([ADR-0028](../../docs/decisions/ADR-0028-auth-structure-under-rule-60.md))                                |
| `src/features/auth/*-screen.tsx`                     | One screen per page: sign in, register, two-factor, forgot and reset password, magic link, verify email, account, account security                                                                                                                                                  |
| `src/features/auth/application/`                     | Who may open what, the commands and queries, and where each step leads (an `AuthPlace`); no router                                                                                                                                                                                  |
| `src/features/auth/infrastructure/`                  | The only file that names a gateway: the local one, until #41                                                                                                                                                                                                                        |
| `src/features/auth/hooks/`                           | `useFollowStep` and `useGoTo` move to a step's place with TanStack Router; `useAccountOutcomes` reads the session again or goes to sign in; `useAuthNotice`                                                                                                                         |
| `src/features/auth/components/`, `models/`, `utils/` | The frames of the auth and account pages and the email-link pages; the search schemas; the route guards                                                                                                                                                                             |
| `src/routes/auth/`, `src/routes/account/`            | Thin routes: the search, the guard, the head, and the screen                                                                                                                                                                                                                        |
| `src/features/auth/**/__tests__/`                    | The tests, beside the code (rule 11): the pages' tests in `src/features/auth/__tests__/`, the unit tests in `application/`, `components/`, `hooks/` and `infrastructure/`; `infrastructure/__tests__/auth-gateway.test.tsx` checks the app as it ships                              |
| `test/auth/`                                         | The tests' support files. `../setup.ts` puts the fake gateway in place; `app.tsx` opens the app at an address (`visit`); `session.ts` signs a test in through it (`signInBrowser`, `sessionCookieFor`); `local-session.ts` makes the app's own `web_session` cookie, for `test:ssr` |

`src/styles.css` has `@source "../../../packages/auth/src/web";`, without which the forms render unstyled in the build.
