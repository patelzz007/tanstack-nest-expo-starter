// The guards the routes put in their `beforeLoad`. The application layer decides; these turn its decision into the
// router's redirect, which the server answers with a 307 and the browser follows without a reload.
import type { Session } from "@repo/contracts";
import { redirect } from "@tanstack/react-router";

import { type AccessDecision, decideSignedInPage, decideSignedOutPage } from "./application/access";

/** What every route's `beforeLoad` is given: the session the root route read. */
interface GuardContext {
  readonly context: { readonly session: Session | null };
}

/** Follows a decision: nothing to do for `stay`, a redirect for the others. */
function follow(decision: AccessDecision): void {
  if (decision.kind === "signIn") {
    throw redirect({ to: "/auth/login", search: decision.returnTo === undefined ? {} : { returnTo: decision.returnTo } });
  }
  if (decision.kind === "leave") throw redirect({ href: decision.href, replace: true });
}

/** For a page that needs a session: a signed-out visitor is sent to sign in, and brought back here afterwards. */
export function requireSignedIn({ context, location }: GuardContext & { readonly location: { readonly href: string } }): void {
  follow(decideSignedInPage(context.session, location.href));
}

/** For a page only signed-out visitors need: someone signed in goes on to their `returnTo`, or home. */
export function requireSignedOut({
  context,
  search,
}: GuardContext & { readonly search: { readonly returnTo?: string | undefined } }): void {
  follow(decideSignedOutPage(context.session, search.returnTo));
}
