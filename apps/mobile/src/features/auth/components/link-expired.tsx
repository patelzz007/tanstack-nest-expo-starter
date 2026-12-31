// What a screen opened from an emailed link shows when the link no longer works: it has expired, was used already, or
// was never one of ours. It says so in the shared words and offers the one way on, such as asking for a new link.
import { Button } from "@repo/ui-native/components/button";
import Link2OffIcon from "lucide-react-native/icons/link-2-off";
import type { ReactElement } from "react";

import { AUTH_MESSAGES } from "../application/auth-display";
import { AuthFrame } from "./auth-frame";

export interface LinkExpiredProps {
  /** The header's line about the screen. */
  readonly tagline: string;
  /** The way on: "Ask for a new link", or "Back to sign in". */
  readonly actionLabel: string;
  readonly onAction: () => void;
}

/** The screen of a link that no longer works. */
export function LinkExpired({ tagline, actionLabel, onAction }: LinkExpiredProps): ReactElement {
  return (
    <AuthFrame
      tagline={tagline}
      title="This link no longer works"
      description={AUTH_MESSAGES.linkExpired}
      badge={{ icon: Link2OffIcon, tone: "destructive" }}
      testID="link-expired"
    >
      <Button label={actionLabel} size="lg" onPress={onAction} />
    </AuthFrame>
  );
}
