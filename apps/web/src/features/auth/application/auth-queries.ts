// The queries of the auth feature: what its routes read about who is signed in. They go through the gateway's
// `SessionReader` port and change nothing, so a route may call them while rendering on the server, and again in the
// browser, as often as it likes. Routes call these and never the gateway.
import type { SessionReader } from "@repo/auth";
import { useAuthGateway } from "@repo/auth/react";
import type { Passkey, Session } from "@repo/contracts";

/**
 * Who is signed in, or `null`. The root route reads it before every page, so that a guard sees the same answer on the
 * server and in the browser.
 */
export function readSession(reader: Pick<SessionReader, "getSession">): Promise<Session | null> {
  return reader.getSession();
}

/**
 * The passkeys of the account signed in, for the security page. It takes the router's context, whose gateway a route
 * hands on without reaching into it.
 */
export function readPasskeys(context: { readonly auth: Pick<SessionReader, "listPasskeys"> }): Promise<Passkey[]> {
  return context.auth.listPasskeys();
}

/**
 * Whether the gateway is the mock, which stands in for the API until #41. Every auth and account page then says so,
 * so that nobody takes its accounts for real ones or waits for an email.
 */
export function useIsDemo(): boolean {
  return useAuthGateway().mode === "mock";
}
