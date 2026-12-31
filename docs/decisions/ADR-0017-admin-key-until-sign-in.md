# ADR-0017: A key protects the admin endpoints until there is sign-in

- **Status:** Accepted (proposed and accepted 2026-12-30). Meant to be temporary.
- **Decided by:** Owner for the admin features; plan for the key
- **Related:** [ADR-0002](ADR-0002-contracts-package.md), [ADR-0005](ADR-0005-api-proxy.md)
- **Source:** [#47](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/47), "Protection"

## Context

The admin app can lock, restore, delete for good and reset. There are no users yet, so the API cannot ask who someone is.
Without anything, whoever reaches the API could reset the data.

## Options

| Option                                           | For                                    | Against                                              |
| ------------------------------------------------ | -------------------------------------- | ---------------------------------------------------- |
| **A key that only the admin app's server knows** | Small; closes the API to everyone else | Says nothing about the person who uses the admin app |
| Wait for sign-in                                 | The real solution                      | The admin features would wait for it                 |
| Leave them open. **Not compared**                | Nothing to set up                      | Anyone who can reach the API can delete everything   |

## Decision

- The endpoints are under `/admin`, in a contract of their own that the web app does not forward.
- The API compares the `x-admin-api-key` header with `ADMIN_API_KEY`. The admin app's server adds it; the browser never
  has it.
- Without a key configured, production refuses with a 403. Development lets everyone through.
- A missing `NODE_ENV` counts as production, so that forgetting it closes the endpoints instead of opening them.
- Every admin change is a PUT or a DELETE. A browser asks for permission before it sends either to another site.

## Consequences

- **Good:** someone who reaches the API or the web app cannot use the admin features.
- **Bad: this does not protect the admin site.** Whoever can open it can use everything in it. Until there is sign-in,
  keep it off the public internet, for example behind a VPN or a password at the reverse proxy.
- **Bad:** the activity log says what happened, not who did it.
- [admin.guard.ts](../../apps/api/src/platform/admin/admin.guard.ts) is the one place that decides. Sign-in replaces the
  key there.

## Look at this again when

- Authentication is built ([#33](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/33)).
