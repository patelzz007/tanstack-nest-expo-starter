// What the pages may show about the demo while the mock stands in for the API: the password, the addresses that act
// out each case, the codes, and the links an email would have carried. The composition root fills it from the mock,
// and leaves it out once the API is live (#41), so the pages never name the mock themselves.

/** One demo address, or code, and what it does. */
export interface DemoScenario {
  readonly email: string;
  readonly result: string;
}

/** The emails the demo would send, by what their link does. */
export type DemoLinkPurpose = "verifyEmail" | "magicLink" | "resetPassword";

/** The demo's facts, for the note under each form. */
export interface DemoGuide {
  readonly password: string;
  readonly twoFactorCode: string;
  readonly backupCode: string;
  readonly scenarios: readonly DemoScenario[];
  /**
   * The page an email to `email` would have linked to, with a fresh token; `name` names the account a verification link
   * creates. Changes with the time, so call it in the browser only.
   */
  readonly linkFor: (purpose: DemoLinkPurpose, email: string, name?: string) => string;
}
