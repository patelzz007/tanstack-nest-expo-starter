// The guards the routes put in their `beforeLoad`. The application layer decides; these turn its decision into the
// router's redirect, which the server answers with a 307 and the browser follows without a reload.
import type { Session } from "@repo/contracts";
import { redirect } from "@tanstack/react-router";

import {
  type AccessDecision,
  decideSignedInPage,
  decideSignedOutPage,
  type SignInDecision,
  signInFrom,
} from "../application/access";

/** What every route's `beforeLoad` is given: the session the root route read. */
interface GuardContext {
  readonly context: { readonly session: Session | null };
}

/** The address a guard was asked for, path and search. */
interface GuardLocation {
  readonly location: { readonly href: string };
}

/** The search of the sign-in page that a decision leads to. */
function signInSearch(decision: SignInDecision): { readonly returnTo?: string } {
  return decision.returnTo === undefined ? {} : { returnTo: decision.returnTo };
}

/** Follows a decision: nothing to do for `stay`, a redirect for the others. */
function follow(decision: AccessDecision): void {
  if (decision.kind === "signIn") throw redirect({ to: "/auth/login", search: signInSearch(decision) });
  if (decision.kind === "leave") throw redirect({ href: decision.href, replace: true });
}

/** For a page that needs a session: a signed-out visitor is sent to sign in, and brought back here afterwards. */
export function requireSignedIn({ context, location }: GuardContext & GuardLocation): void {
  follow(decideSignedInPage(context.session, location.href));
}

/**
 * For the pages of the account: as `requireSignedIn`, and gives them the session as `account`, which they may then
 * read without asking whether someone is signed in.
 */
export function requireAccount({ context, location }: GuardContext & GuardLocation): { readonly account: Session } {
  if (context.session === null) throw redirect({ to: "/auth/login", search: signInSearch(signInFrom(location.href)) });

  return { account: context.session };
}

/** For a page only signed-out visitors need: someone signed in goes on to their `returnTo`, or home. */
export function requireSignedOut({
  context,
  search,
}: GuardContext & { readonly search: { readonly returnTo?: string | undefined } }): void {
  follow(decideSignedOutPage(context.session, search.returnTo));
}
