// The queries of the auth feature: what the routes read about the visitor. They change nothing.
import type { SessionReader } from "@repo/auth";
import { useAuthGateway } from "@repo/auth/react";
import type { Invite, Passkey, Session } from "@repo/contracts";

/**
 * The session of the request being rendered, or of the browser tab, or `null` when nobody is signed in. The root route
 * reads it before every page, on the server and again in the browser, so that a guard decides the same in both.
 */
export async function readSession(reader: Pick<SessionReader, "getSession">): Promise<Session | null> {
  return reader.getSession();
}

/** An invitation as its page shows it: still open, with the token to accept it by, or no longer usable. */
export type InviteVisit =
  | { readonly kind: "open"; readonly invite: Invite; readonly token: string }
  | { readonly kind: "expired" };

/** The invitation behind `token`. A page opened without a token is treated as an expired invitation. */
export async function readInvite(reader: Pick<SessionReader, "getInvite">, token: string | undefined): Promise<InviteVisit> {
  if (token === undefined) return { kind: "expired" };

  const lookup = await reader.getInvite(token);
  return lookup.kind === "valid" ? { kind: "open", invite: lookup.invite, token } : { kind: "expired" };
}

/** What a loader of an auth page reads from the router's context: the gateway's queries. */
export interface ReaderContext<TQuery extends keyof SessionReader> {
  readonly context: { readonly auth: Pick<SessionReader, TQuery> };
}

/** The passkeys of the admin signed in, for the security page; read on the server too, so the list is in the HTML. */
export async function loadPasskeys({ context }: ReaderContext<"listPasskeys">): Promise<Passkey[]> {
  return context.auth.listPasskeys();
}

/** The accept-invitation page's loader: the invitation behind the token of its address, read on the server too. */
export async function loadInvite({
  context,
  deps,
}: ReaderContext<"getInvite"> & { readonly deps: { readonly token: string | undefined } }): Promise<InviteVisit> {
  return readInvite(context.auth, deps.token);
}

/**
 * Whether the gateway is the mock, which stands in for the API until #41. Every auth and account page then says so, so
 * that nobody takes its accounts for real ones or waits for an email.
 */
export function useIsDemo(): boolean {
  return useAuthGateway().mode === "mock";
}
