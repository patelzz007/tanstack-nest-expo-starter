// The demo's facts, read from the mock, for the notes under the admin sign-in forms. Only this folder names the mock.
import type { AuthMode } from "@repo/auth";
import {
  DEMO_BACKUP_CODE,
  DEMO_EMAILS,
  DEMO_INVITE_TOKEN,
  DEMO_PASSWORD,
  DEMO_SCENARIOS,
  DEMO_TWO_FACTOR_CODE,
  demoTokenFor,
} from "@repo/auth/mock";

import { AUTH_PAGES } from "../application/auth-steps";
import type { DemoGuide, DemoLinkPurpose, DemoScenario } from "../application/demo";

/** The page each emailed link opens. */
const LINK_PAGES: Readonly<Record<DemoLinkPurpose, string>> = {
  magicLink: AUTH_PAGES.magicLink,
  resetPassword: AUTH_PAGES.resetPassword,
};

/**
 * The addresses to try, as they act on the admin app: the admin first, since it is the one that gets in, and the
 * ordinary account next, which signs in but has no admin access. The two-factor user is left out: only the admin's
 * code matters here.
 */
const ADMIN_SCENARIOS: readonly DemoScenario[] = [
  { email: DEMO_EMAILS.admin, result: `An admin. Asks for the code ${DEMO_TWO_FACTOR_CODE}, or backup code ${DEMO_BACKUP_CODE}` },
  { email: DEMO_EMAILS.signsIn, result: "Signs in, but has no admin access" },
  ...DEMO_SCENARIOS.filter(
    (scenario): boolean =>
      scenario.email !== DEMO_EMAILS.admin && scenario.email !== DEMO_EMAILS.signsIn && scenario.email !== DEMO_EMAILS.twoFactor,
  ),
];

/** The demo guide while the gateway is the mock, and none once it is the API. */
export function startDemoGuide(mode: AuthMode): DemoGuide | undefined {
  if (mode !== "mock") return undefined;

  return {
    password: DEMO_PASSWORD,
    twoFactorCode: DEMO_TWO_FACTOR_CODE,
    backupCode: DEMO_BACKUP_CODE,
    scenarios: ADMIN_SCENARIOS,
    linkFor: (purpose: DemoLinkPurpose, email: string): string =>
      `${LINK_PAGES[purpose]}?${new URLSearchParams({ token: demoTokenFor(purpose, email, Date.now()) }).toString()}`,
    inviteLink: `${AUTH_PAGES.acceptInvite}?${new URLSearchParams({ token: DEMO_INVITE_TOKEN }).toString()}`,
  };
}
