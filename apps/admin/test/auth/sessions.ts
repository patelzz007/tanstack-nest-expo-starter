// Signed-in sessions for the tests, made the way the sign-in page makes them: through the fake gateway, so that they
// stay valid whatever the fake's record looks like.
import {
  createMemorySessionStore,
  createFakeAuthGateway,
  TEST_EMAILS,
  TEST_PASSWORD,
  TEST_TWO_FACTOR_CODE,
} from "@repo/auth/testing";

import { TEST_SESSION_COOKIE } from "./fake-gateway";

/** A test account: an admin, or someone with an ordinary account, whom the admin app refuses. */
export type TestAccount = "admin" | "user";

/** The value the admin app keeps in its session cookie once `account` has signed in. */
export async function sessionValue(account: TestAccount): Promise<string> {
  const store = createMemorySessionStore();
  const gateway = createFakeAuthGateway({ sessionStore: store });
  const email = account === "admin" ? TEST_EMAILS.admin : TEST_EMAILS.signsIn;
  const outcome = await gateway.signIn({ email, password: TEST_PASSWORD });
  if (outcome.kind === "twoFactorRequired") await gateway.verifyTwoFactor(outcome.challenge, { code: TEST_TWO_FACTOR_CODE });

  const value = await store.read();
  if (value === null) throw new Error(`The test account ${email} did not sign in`);
  return value;
}

/** The `Cookie` header of a request from someone signed in as `account`. */
export async function sessionCookie(account: TestAccount): Promise<string> {
  return `${TEST_SESSION_COOKIE}=${encodeURIComponent(await sessionValue(account))}`;
}

/** Signs the browser in as `account`, as the sign-in page does. */
export async function signInBrowser(account: TestAccount): Promise<void> {
  document.cookie = `${await sessionCookie(account)}; Path=/`;
}

/** Signs the browser out. */
export function signOutBrowser(): void {
  document.cookie = `${TEST_SESSION_COOKIE}=; Path=/; Max-Age=0`;
}
