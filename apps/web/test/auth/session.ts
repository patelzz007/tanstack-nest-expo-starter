// Signs a test in without going through the sign-in page: the session cookie the mock gateway writes once a demo account
// has signed in, for the browser's `document.cookie` or a request's `cookie` header.
import { createMemorySessionStore, createMockAuthGateway, DEMO_EMAILS, DEMO_PASSWORD } from "@repo/auth/mock";

import { SESSION_COOKIE } from "../../src/features/auth/infrastructure/auth-gateway";

/** The stored session of a demo account that signs in with its password alone, as the mock keeps it. */
export async function sessionValueFor(email: string = DEMO_EMAILS.signsIn): Promise<string> {
  const store = createMemorySessionStore();
  const outcome = await createMockAuthGateway({ sessionStore: store }).signIn({ email, password: DEMO_PASSWORD });
  const value = await store.read();
  if (outcome.kind !== "signedIn" || value === null) throw new Error(`${email} does not sign in with its password alone`);

  return value;
}

/** `name=value` of the session cookie of `email`, as a browser sends it. */
export async function sessionCookieFor(email: string = DEMO_EMAILS.signsIn): Promise<string> {
  return `${SESSION_COOKIE}=${encodeURIComponent(await sessionValueFor(email))}`;
}

/** Signs the test's browser in as `email`. */
export async function signInBrowser(email: string = DEMO_EMAILS.signsIn): Promise<void> {
  document.cookie = `${await sessionCookieFor(email)}; Path=/`;
}

/** Signs the test's browser out, whoever was signed in. */
export function signOutBrowser(): void {
  document.cookie = `${SESSION_COOKIE}=; Path=/; Max-Age=0`;
}
