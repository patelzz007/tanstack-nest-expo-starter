// What the pages of an emailed link say once it is sent, when the step that sent it left no message on the page, as
// after a reload. Like the shared messages, none says whether the address has an account.
import { AUTH_MESSAGES } from "@repo/auth";
import type { Email } from "@repo/contracts";

/** The words of each email that leads back to the app. */
export const EMAIL_SENT_COPY = {
  /** The sign-in link. */
  magicLink: AUTH_MESSAGES.magicLinkSent,
  /** The link that verifies an address. Only someone who registered or signed in with it gets this far. */
  verification: (email: Email): string => `We sent a verification link to ${email}. Open it to continue.`,
};
