// The guards the routes put in `beforeLoad`. They ask the application layer who may see the page and carry out the
// answer with the router. Thrown on the server, a redirect becomes a 307 response, so a page is never rendered for a
// visitor who may not see it.
import type { Session, SessionUser } from "@repo/contracts";
import { redirect } from "@tanstack/react-router";

import { adminPageVisit, noAccessPageVisit, SIGN_IN_PATH, signInPageVisit, withReturnTo } from "../application/access";

/** What a guard reads from `beforeLoad`: the session the root route put in the context, and the address asked for. */
export interface GuardInput {
  readonly context: { readonly session: Session | null };
  readonly location: { readonly href: string };
}

/** For a page only admins may open. Gives the admin's session to the page, and to the pages under it, as `account`. */
export function requireAdmin({ context, location }: GuardInput): { readonly account: Session } {
  const visit = adminPageVisit(context.session, location.href);
  if (visit.kind === "leave") throw redirect({ href: visit.href });

  return { account: visit.account };
}

/** For the no-access page, which only an account without the admin role sees. Gives that account to the page. */
export function requireRefusedAccount({ context }: GuardInput, returnTo: string | undefined): { readonly account: SessionUser } {
  const visit = noAccessPageVisit(context.session, returnTo);
  if (visit.kind === "leave") throw redirect({ href: visit.href });

  return { account: visit.account };
}

/** What a sign-in page's guard reads: the session, and the page to return to from its search. */
export interface SignInGuardInput {
  readonly context: { readonly session: Session | null };
  readonly search: { readonly returnTo?: string | undefined };
}

/** For a page for signing in: an admin, signed in already, goes on to the page they came for. */
export function requireNoAdmin({ context, search }: SignInGuardInput): void {
  const visit = signInPageVisit(context.session, search.returnTo);
  if (visit.kind === "leave") throw redirect({ href: visit.href, replace: true });
}

/**
 * For the two-factor page, which needs the challenge of a password step: without one, it is back to sign in. Gives the
 * challenge to the page.
 */
export function requireChallenge({
  search,
}: {
  readonly search: SignInGuardInput["search"] & { readonly challenge?: string | undefined };
}): { readonly challenge: string } {
  if (search.challenge === undefined) throw redirect({ href: withReturnTo(SIGN_IN_PATH, search.returnTo), replace: true });

  return { challenge: search.challenge };
}
