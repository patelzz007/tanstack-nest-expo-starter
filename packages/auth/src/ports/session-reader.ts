import type { Passkey, Session } from "@repo/contracts";

import type { InviteLookup } from "../outcomes";

/**
 * The read side of auth: queries that change nothing, so a route can call them while it renders, on the server and again
 * in the browser, as often as it likes. Every other gateway method is a command.
 */
export interface SessionReader {
  /** The current session, or `null` when nobody is signed in or the session has expired. */
  getSession(): Promise<Session | null>;
  /** The invitation behind an emailed link, for the accept screen to show before anything is sent. */
  getInvite(token: string): Promise<InviteLookup>;
  /** The passkeys of the signed-in account, newest first. Throws `SignedOutError` without a session. */
  listPasskeys(): Promise<Passkey[]>;
}
