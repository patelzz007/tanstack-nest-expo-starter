// The queries of the auth feature: what the routes read about the visitor. They change nothing.
import { AuthUnavailableError, type SessionReader, unavailableMessage } from "@repo/auth";
import type { Invite, Passkey, Session } from "@repo/contracts";

/**
 * The session of the request being rendered, or of the browser tab, or `null` when nobody is signed in. The root route
 * reads it before every page, on the server and again in the browser, so that a guard decides the same in both.
 */
export async function readSession(reader: Pick<SessionReader, "getSession">): Promise<Session | null> {
  return reader.getSession();
}

/**
 * An invitation as its page shows it: still open, with the token to accept it by, no longer usable, or not to be looked
 * up because the server cannot be reached, with the message that says so.
 */
export type InviteVisit =
  | { readonly kind: "open"; readonly invite: Invite; readonly token: string }
  | { readonly kind: "expired" }
  | { readonly kind: "unavailable"; readonly message: string };

/**
 * The invitation behind `token`. A page opened without a token is treated as an expired invitation. A server that cannot
 * be reached is said on the page, as a form says it; any other exception is a bug and is not caught.
 */
export async function readInvite(reader: Pick<SessionReader, "getInvite">, token: string | undefined): Promise<InviteVisit> {
  if (token === undefined) return { kind: "expired" };

  try {
    const lookup = await reader.getInvite(token);
    return lookup.kind === "valid" ? { kind: "open", invite: lookup.invite, token } : { kind: "expired" };
  } catch (error) {
    if (error instanceof AuthUnavailableError) return { kind: "unavailable", message: unavailableMessage(error) };
    throw error;
  }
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
