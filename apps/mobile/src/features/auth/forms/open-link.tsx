// What a screen opened from an emailed link does at once: it hands the link's token to its command (verify the address,
// or sign in) and shows a spinner meanwhile. Signed in, it moves on; a link that has expired or was used says so; a
// server that cannot be reached says so and offers to try again, since the link may still work.
import { Alert } from "@repo/ui-native/components/alert";
import { Button } from "@repo/ui-native/components/button";
import { Spinner } from "@repo/ui-native/components/spinner";
import Link2Icon from "lucide-react-native/icons/link-2";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { View } from "react-native";

import type { AuthStep } from "../application/auth-commands";
import { type NextStep, useAuthCommand } from "./auth-command";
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
}

/** The screen of an emailed link while it is checked, and if it fails. */
export function OpenLink({ tagline, open, onNextStep, onSignIn }: OpenLinkProps): ReactElement {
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
    if (hasStarted.current) return;
    hasStarted.current = true;
    void run("open", open);
  }, [open, run]);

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
