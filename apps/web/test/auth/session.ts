// Signs a test in without going through the sign-in page: the session cookie the fake gateway writes once a test account
// has signed in, for the browser's `document.cookie` or a request's `cookie` header.
import { createMemorySessionStore, createFakeAuthGateway, TEST_EMAILS, TEST_PASSWORD } from "@repo/auth/testing";

import { TEST_SESSION_COOKIE } from "./fake-gateway";

/** The stored session of a test account that signs in with its password alone, as the fake keeps it. */
export async function sessionValueFor(email: string = TEST_EMAILS.signsIn): Promise<string> {
  const store = createMemorySessionStore();
  const outcome = await createFakeAuthGateway({ sessionStore: store }).signIn({ email, password: TEST_PASSWORD });
  const value = await store.read();
  if (outcome.kind !== "signedIn" || value === null) throw new Error(`${email} does not sign in with its password alone`);

  return value;
}

/** `name=value` of the session cookie of `email`, as a browser sends it. */
export async function sessionCookieFor(email: string = TEST_EMAILS.signsIn): Promise<string> {
  return `${TEST_SESSION_COOKIE}=${encodeURIComponent(await sessionValueFor(email))}`;
}

/** Signs the test's browser in as `email`. */
export async function signInBrowser(email: string = TEST_EMAILS.signsIn): Promise<void> {
  document.cookie = `${await sessionCookieFor(email)}; Path=/`;
}

/** Signs the test's browser out, whoever was signed in. */
export function signOutBrowser(): void {
  document.cookie = `${TEST_SESSION_COOKIE}=; Path=/; Max-Age=0`;
}
