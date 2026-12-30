// The guards the routes put in `beforeLoad`. They ask the application layer who may see the page and carry out the
// answer with the router. Thrown on the server, a redirect becomes a 307 response, so a page is never rendered for a
// visitor who may not see it.
import type { Session, SessionUser } from "@repo/contracts";
import { redirect } from "@tanstack/react-router";

import { adminPageVisit, noAccessPageVisit } from "./application/access";

/** What a guard reads from `beforeLoad`: the session the root route put in the context, and the address asked for. */
export interface GuardInput {
  readonly context: { readonly session: Session | null };
  readonly location: { readonly href: string };
}

/** For a page only admins may open. */
export function requireAdmin({ context, location }: GuardInput): void {
  const visit = adminPageVisit(context.session, location.href);
  if (visit.kind === "leave") throw redirect({ href: visit.href });
}

/** For the no-access page, which only an account without the admin role sees. Gives that account to the page. */
export function requireRefusedAccount({ context }: GuardInput, returnTo: string | undefined): { readonly account: SessionUser } {
  const visit = noAccessPageVisit(context.session, returnTo);
  if (visit.kind === "leave") throw redirect({ href: visit.href });

  return { account: visit.account };
}
