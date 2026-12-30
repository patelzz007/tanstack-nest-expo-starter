// The notice every auth and account page shows while the mock gateway stands in for the API (#41 removes it), so
// nobody takes the demo for a real sign-in. It stays on screen and cannot be closed. A note, not an alert: it is part of
// the page, read in its place, not announced on every visit.
import { Alert, AlertDescription } from "@repo/ui/components/alert";
import type { JSX } from "react";

/** The banner's words. */
export const DEMO_BANNER_MESSAGE = "Demo sign-in: accounts are not real and no email is sent.";

export interface DemoBannerProps {
  /** The notice, the default one unless the app has its own. */
  readonly message?: string;
  readonly className?: string;
}

/** A lasting notice that this sign-in is a demo. The app shows it only while its gateway's `mode` is `"mock"`. */
export function DemoBanner({ message = DEMO_BANNER_MESSAGE, className }: DemoBannerProps): JSX.Element {
  return (
    <Alert variant="warning" size="sm" role="note" data-slot="demo-banner" className={className}>
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}
