# ADR-0005: Browsers reach the API through `/api` on our own servers

- **Status:** Accepted (proposed and accepted 2026-12-30). It replaced an earlier plan to use server functions.
- **Decided by:** Plan
- **Related:** [ADR-0007](ADR-0007-query-method-for-searches.md), [ADR-0017](ADR-0017-admin-key-until-sign-in.md),
  [ADR-0018](ADR-0018-droplet-behind-our-own-proxy.md)
- **Source:** [#20](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/20), "How the browser reaches the API"

## Context

Web and admin render on a server, and the same calls are repeated in the browser. Sign-in will come later, and its token
must not be readable by JavaScript in the page.

## Options

| Option                                                 | For                                                  | Against                                                                               |
| ------------------------------------------------------ | ---------------------------------------------------- | ------------------------------------------------------------------------------------- |
| **`/api/*` on the app's server, forwarded to the API** | All methods; same origin; secrets stay on the server | One hop more; we must decide what may pass                                            |
| TanStack Start server functions (the first plan)       | Part of the framework                                | Only GET and POST; one function to write per endpoint                                 |
| The browser calls the API directly                     | No extra hop                                         | Needs CORS, and cross-site cookies or a token that JavaScript can read                |
| The reverse proxy sends `/api` straight to the API     | No code of ours                                      | Development and production differ; the API would have to handle the browser's cookies |

## Decision

`forwardToApi` in `@repo/query/proxy` handles `/api/*` in both apps. While rendering, the server calls the API directly
at `API_URL`. Mobile calls the API directly as well.

## Rules it enforces

- It forwards only the endpoints of the contracts it is given, and builds the path anew instead of copying the browser's.
- The admin endpoints pass only if an app asks for them by name. Web does not, so they answer 404 there.
- A change that comes from another site is refused, by `Sec-Fetch-Site`, or by `Origin` when the browser does not send it.
- Only listed headers pass. A browser's cookies, `authorization` and admin key do not.
- `authenticate` is the one place that adds headers for the API. Today only the admin app uses it, for its key.

## Consequences

- **Good:** a page and its data share one address, in development as in production.
- **Good:** the browser never learns the API's address or the admin key.
- **Bad:** each call from a browser passes through one more process, which also holds a connection for each live stream.
- **Bad:** `VITE_SITE_URL` must be the real public address. Behind nginx the `Host` header must be passed on as well, or
  a change from a browser that does not send `Sec-Fetch-Site` is refused.

## Look at this again when

- The extra hop is measured to matter. It has not been measured.
- Authentication is built: the session cookie is read in `authenticate`.
