// The demo's facts, read from the mock, for the notes under the web sign-in forms. Only this folder names the mock.
import type { AuthMode } from "@repo/auth";
import { DEMO_BACKUP_CODE, DEMO_PASSWORD, DEMO_SCENARIOS, DEMO_TWO_FACTOR_CODE, demoTokenFor } from "@repo/auth/mock";

import type { DemoGuide, DemoLinkPurpose } from "../application/demo";

/** The page each emailed link opens. */
const LINK_PAGES: Readonly<Record<DemoLinkPurpose, string>> = {
  verifyEmail: "/auth/verify-email",
  magicLink: "/auth/magic-link",
  resetPassword: "/auth/reset-password",
};

/** The demo guide while the gateway is the mock, and none once it is the API. */
export function startDemoGuide(mode: AuthMode): DemoGuide | undefined {
  if (mode !== "mock") return undefined;

  return {
    password: DEMO_PASSWORD,
    twoFactorCode: DEMO_TWO_FACTOR_CODE,
    backupCode: DEMO_BACKUP_CODE,
    scenarios: DEMO_SCENARIOS,
    linkFor: (purpose: DemoLinkPurpose, email: string, name?: string): string =>
      `${LINK_PAGES[purpose]}?${new URLSearchParams({ token: demoTokenFor(purpose, email, Date.now(), name) }).toString()}`,
  };
}
