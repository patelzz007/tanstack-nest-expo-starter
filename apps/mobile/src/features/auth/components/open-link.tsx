// What a screen opened from an emailed link does at once: it hands the link's token to its command (verify the address,
// or sign in) and shows a spinner meanwhile. Signed in, it moves on; a link that has expired or was used says so; a
// server that cannot be reached says so and offers to try again, since the link may still work.
//
// Someone already signed in is asked first (#26 review R2): a link signs in with the account it was sent to, so a link
// someone else sent could otherwise swap the account on this phone without a word. The screen waits for Continue, or
// leaves them signed in as they were.
import { Alert } from "@repo/ui-native/components/alert";
import { Button } from "@repo/ui-native/components/button";
import { Spinner } from "@repo/ui-native/components/spinner";
import Link2Icon from "lucide-react-native/icons/link-2";
import UserRoundCheckIcon from "lucide-react-native/icons/user-round-check";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { View } from "react-native";

import type { AuthStep } from "../application/auth-commands";
import { useSession } from "../application/auth-queries";
import { type NextStep, useAuthCommand } from "../hooks/use-auth-command";
import { AuthFrame } from "./auth-frame";
import { LinkExpired } from "./link-expired";

export interface OpenLinkProps {
  /** The header's line about the screen. */
  readonly tagline: string;
  /** The link's command, with its token. Run once, when the screen opens, and again on "Try again". */
  readonly open: () => Promise<AuthStep>;
  /** What the link led to: signed in, or a two-factor code to type first. */
  readonly onNextStep: (step: NextStep) => void;
  /** "Back to sign in", for a link that no longer works. */
  readonly onSignIn: () => void;
  /** "Stay signed in as …", for someone already signed in who does not open the link: back where they were going. */
  readonly onStay: () => void;
}

/** The screen of an emailed link while it is checked, and if it fails. */
export function OpenLink({ tagline, open, onNextStep, onSignIn, onStay }: OpenLinkProps): ReactElement {
  const snapshot = useSession();
  // Who was signed in when the screen opened, until they choose to continue. Read once: the link signs in as it
  // answers, and that must not bring the question back.
  const [signedInAs, setSignedInAs] = useState((): string | null =>
    snapshot.status === "signedIn" ? snapshot.session.user.email : null,
  );
  const [failure, setFailure] = useState<string | null>(null);
  const [isExpired, setExpired] = useState(false);
  const feedback = {
    show: ({ message }: { readonly message: string }): void => setFailure(message),
    clear: (): void => setFailure(null),
  };
  const { run } = useAuthCommand<"open">(feedback, (step: NextStep): void => {
    if (step.kind === "linkExpired") setExpired(true);
    else onNextStep(step);
  });
  // A link is opened once: the screen renders again as it answers, which must not send the token again.
  const hasStarted = useRef(false);
  useEffect((): void => {
    if (signedInAs !== null || hasStarted.current) return;
    hasStarted.current = true;
    void run("open", open);
  }, [signedInAs, open, run]);

  if (signedInAs !== null) {
    return (
      <AuthFrame
        tagline={tagline}
        title="You are already signed in"
        description={`You are signed in as ${signedInAs}. Opening this link signs you in with the account it was sent to.`}
        badge={{ icon: UserRoundCheckIcon, tone: "warning" }}
        testID="open-link-signed-in"
      >
        <View className="gap-3">
          <Button label="Continue" size="lg" onPress={(): void => setSignedInAs(null)} />
          <Button label={`Stay signed in as ${signedInAs}`} variant="outline" size="lg" onPress={onStay} />
        </View>
      </AuthFrame>
    );
  }
  if (isExpired) return <LinkExpired tagline={tagline} actionLabel="Back to sign in" onAction={onSignIn} />;
  return (
    <AuthFrame
      tagline={tagline}
      title="Checking your link"
      description="This takes a moment."
      badge={{ icon: Link2Icon, tone: "info" }}
      testID="open-link"
    >
      {failure === null ? (
        <View className="items-center py-4">
          <Spinner size="lg" accessibilityLabel="Checking your link" />
        </View>
      ) : (
        <>
          <Alert tone="error" message={failure} />
          <Button label="Try again" size="lg" onPress={(): void => void run("open", open)} />
        </>
      )}
    </AuthFrame>
  );
}
