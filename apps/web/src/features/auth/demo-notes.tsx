// The demo notes under the web sign-in forms, from the facts the composition root put in the router's context. None
// shows once the API is live, since there is then no demo guide.
import { DemoBanner } from "@repo/auth/web/demo-banner";
import { DemoNote } from "@repo/auth/web/demo-note";
import { ClientOnly } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { useIsDemo } from "./application/auth-queries";
import type { DemoGuide, DemoLinkPurpose, DemoScenario } from "./application/demo";

/** The password and the addresses to try, under the sign-in form. */
export function SignInDemoNote({ demo }: { readonly demo: DemoGuide | undefined }): ReactElement | null {
  if (demo === undefined) return null;

  return <DemoNote password={demo.password} scenarios={demo.scenarios} />;
}

/** The demo's codes, as the note lists them. */
function codesOf(demo: DemoGuide): readonly DemoScenario[] {
  return [
    { email: demo.twoFactorCode, result: "The code the authenticator app would show" },
    { email: demo.backupCode, result: "A backup code" },
  ];
}

/** The demo's codes, under the two-factor form. */
export function TwoFactorDemoNote({ demo }: { readonly demo: DemoGuide | undefined }): ReactElement | null {
  if (demo === undefined) return null;

  return <DemoNote scenarios={codesOf(demo)} copy={{ scenarios: "Use one of these codes:" }} />;
}

export interface EmailDemoNoteProps {
  readonly demo: DemoGuide | undefined;
  /** What the email that was not sent would have done. */
  readonly purpose: DemoLinkPurpose;
  readonly email: string;
  /** The name typed in when registering, for a verification link. */
  readonly name?: string | undefined;
}

/**
 * The link the email would have carried, since the demo sends none. Its token holds the time it was made, so it is made
 * in the browser only: made on the server too, the two would differ.
 */
export function EmailDemoNote({ demo, purpose, email, name }: EmailDemoNoteProps): ReactElement | null {
  if (demo === undefined) return null;

  return (
    <ClientOnly fallback={null}>
      <DemoNote linkHref={demo.linkFor(purpose, email, name)} defaultOpen />
    </ClientOnly>
  );
}

/** The banner that stays above every auth and account page while the mock signs in, and nothing once the API does. */
export function DemoModeBanner(): ReactElement | null {
  return useIsDemo() ? <DemoBanner /> : null;
}
