// Signed-in sessions for the tests, made the way the sign-in page makes them: through the mock gateway, so that they
// stay valid whatever the mock's record looks like.
import {
  createMemorySessionStore,
  createMockAuthGateway,
  DEMO_EMAILS,
  DEMO_PASSWORD,
  DEMO_TWO_FACTOR_CODE,
} from "@repo/auth/mock";

import { SESSION_COOKIE } from "../../src/features/auth/infrastructure/auth-gateway";

/** A demo account: an admin, or someone with an ordinary account, whom the admin app refuses. */
export type DemoAccount = "admin" | "user";

/** The value the admin app keeps in its session cookie once `account` has signed in. */
export async function sessionValue(account: DemoAccount): Promise<string> {
  const store = createMemorySessionStore();
  const gateway = createMockAuthGateway({ sessionStore: store });
  const email = account === "admin" ? DEMO_EMAILS.admin : DEMO_EMAILS.signsIn;
  const outcome = await gateway.signIn({ email, password: DEMO_PASSWORD });
  if (outcome.kind === "twoFactorRequired") await gateway.verifyTwoFactor(outcome.challenge, { code: DEMO_TWO_FACTOR_CODE });

  const value = await store.read();
  if (value === null) throw new Error(`The demo account ${email} did not sign in`);
  return value;
}

/** The `Cookie` header of a request from someone signed in as `account`. */
export async function sessionCookie(account: DemoAccount): Promise<string> {
  return `${SESSION_COOKIE}=${encodeURIComponent(await sessionValue(account))}`;
}

/** Signs the browser in as `account`, as the sign-in page does. */
export async function signInBrowser(account: DemoAccount): Promise<void> {
  document.cookie = `${await sessionCookie(account)}; Path=/`;
}

/** Signs the browser out. */
export function signOutBrowser(): void {
  document.cookie = `${SESSION_COOKIE}=; Path=/; Max-Age=0`;
}
