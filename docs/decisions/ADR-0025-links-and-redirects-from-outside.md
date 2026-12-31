# ADR-0025: An emailed link asks before it switches accounts, and a provider's redirect must be https

- **Status:** Accepted (accepted 2026-12-31; confirmed by the owner 2026-12-31)
- **Decided by:** Agent, confirmed by the owner: the coordinating agent decided both after an independent review
  (risks R2 and R3), and the owner confirmed them on 2026-12-31.
- **Related:** [ADR-0021](ADR-0021-shared-auth-package.md), [ADR-0022](ADR-0022-mock-sign-in-until-41.md)
- **Source:** [#28](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/28),
  [#29](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/29),
  [#32](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/32), the
  [plan](../initiatives/auth-ui/IMPLEMENTATION-PLAN.md) (review decisions)

Two decisions about addresses that come from outside the app, recorded together because they answer the same review.

## Context

- **Emailed links.** The magic-link and verify-email pages sign in with the account the link was sent to, and they
  opened the link as soon as the page loaded. They are open to someone already signed in, because verifying a changed
  address needs that. Someone could send a signed-in person a link to the sender's own account
  (`mobile://auth/magic-link?token=…`), and the person's session would be replaced without a word (login CSRF).
- **Provider redirects.** Signing in with Google or another provider may answer `redirect` with a URL. Web passes it to
  `window.location.assign`, mobile to `Linking.openURL`. A `javascript:` or `data:` URL would run in the app's origin.
  The mock never answers `redirect`; the API will (#37, #41).

## Options

| Option                                                       | For                                         | Against                                                   |
| ------------------------------------------------------------ | ------------------------------------------- | --------------------------------------------------------- |
| **Ask a signed-in person before the link runs**              | Nothing changes without the person's choice | One more step, even when the link is for the same account |
| Refuse the link while signed in                              | Simplest                                    | Verifying a changed address would need a sign-out first   |
| Bind the link to the session on the server. Not possible yet | No question at all                          | Needs #33 and #41                                         |

| Option                                       | For                     | Against                           |
| -------------------------------------------- | ----------------------- | --------------------------------- |
| **Accept only `https:`, in the shared core** | One check for every app | Any https host passes             |
| A list of known provider hosts               | Tighter                 | The hosts are not known until #37 |

## Decision

- **A signed-in person is asked first.** On the magic-link and verify-email pages, when someone is signed in, the link
  does not run on load. The page says "You are signed in as <email>. Opening this link signs you in with the account it
  was sent to." with two buttons: Continue, which runs the link, and "Stay signed in as <email>", which goes to
  `returnTo` or home and leaves the link unused.
  - Web: `OpenLinkPanel` in `@repo/auth/web` takes `signedInAs` and `onStaySignedIn`; `features/auth/email-pages.tsx`
    passes the session's email from the root route. The page title becomes "Open this link?".
  - Admin: the same panel on `/auth/magic-link`, titled "Sign in with this link?". Admin has no verify-email page.
  - Mobile: `features/auth/forms/open-link.tsx`, titled "You are already signed in". Who is signed in is read once, when
    the screen opens.
  - It asks even when the link is for the account already signed in.
  - The reset-password page does not ask: it signs nobody in. The admin invitation page does not ask either: it runs
    only when the person fills in and sends its form.
- **A provider's redirect is followed only to an https page.** `signInWithProvider` in
  `packages/auth/src/application/provider.ts` turns a `redirect` outcome into a `redirect` step only when the URL starts
  with `https://`, has a host, is at most 2048 characters and has no white space or control characters. Anything else
  becomes an `error` step: "We could not start signing in with that provider. Try again, or sign in another way." The
  check is a pattern, not `new URL`, which not every phone runtime implements fully.

## Consequences

- **Good:** a link from someone else cannot switch a signed-in account without the person choosing it. Tests on web,
  admin and mobile check that nothing runs before the answer, that Stay keeps the first account, and that Continue signs
  in with the link's account. On mobile a test also continues to an account with two-factor on.
- **Good:** no provider answer can run script in the app.
- **Bad:** someone opening their own link while signed in gets one more step.
- **Bad:** any https host passes the redirect check.

## Look at this again when

- #41 binds links to a session on the server: the question may then go.
- #37 knows the providers' hosts: check the host as well.
