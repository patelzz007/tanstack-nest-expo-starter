// "Check your email": what the phone shows once a link is on its way, after a reset, a registration or a sign-in link
// was asked for. It says where the link went in words that never reveal whether the address has an account, offers to
// send it again, and in the demo opens the link itself, since no email arrives. The mockup's "Open email app" is left
// out: Android has no way to open the inbox without another dependency, and `mailto:` starts a new message instead.
import { Alert } from "@repo/ui-native/components/alert";
import { Button } from "@repo/ui-native/components/button";
import MailCheckIcon from "lucide-react-native/icons/mail-check";
import { type ReactElement, type ReactNode, useState } from "react";

import type { AuthStep } from "../application/auth-commands";
import type { AuthDemo } from "../application/auth-runtime";
import { useAuthCommand } from "./auth-command";
import { AuthFrame, FrameFooter } from "./auth-frame";
import { DemoNote } from "./demo-note";

export interface EmailSentProps {
  /** The header's line about the screen. */
  readonly tagline: string;
  /** Where the link went, from the shared messages. */
  readonly message: string;
  /** What "Send it again" says once it has sent; the same words for every address. */
  readonly resentMessage: string;
  /** Sends the link again, which answers a sent email or an error; `undefined` when the address is not known here. */
  readonly resend: (() => Promise<AuthStep>) | undefined;
  /** In the demo, opens the link the email holds; `undefined` when the address is not known here. */
  readonly onOpenLink: ((demo: AuthDemo) => void) | undefined;
  /** The way back, under the buttons ("Wrong address? Start over"). */
  readonly footer: ReactNode;
  readonly testID: string;
}

/** The screen that says a link is on its way. */
export function EmailSent({ tagline, message, resentMessage, resend, onOpenLink, footer, testID }: EmailSentProps): ReactElement {
  const [notice, setNotice] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const feedback = {
    show: ({ message: failed }: { readonly message: string }): void => setFailure(failed),
    clear: (): void => {
      setFailure(null);
      setNotice(null);
    },
  };
  // Asking again answers the same as the first time: sent, or an error to show.
  const { pending, run } = useAuthCommand<"resend">(feedback, (): void => setNotice(resentMessage));

  return (
    <AuthFrame
      tagline={tagline}
      title="Check your email"
      description={message}
      badge={{ icon: MailCheckIcon, tone: "success" }}
      testID={testID}
    >
      {notice === null ? null : <Alert tone="success" message={notice} />}
      {failure === null ? null : <Alert tone="error" message={failure} />}
      {resend === undefined ? null : (
        <Button
          label={pending === null ? "Send it again" : "Sending…"}
          variant="outline"
          size="lg"
          loading={pending !== null}
          disabled={pending !== null}
          onPress={(): void => void run("resend", resend)}
        />
      )}
      <FrameFooter>{footer}</FrameFooter>
      <DemoNote onOpenLink={onOpenLink} />
    </AuthFrame>
  );
}
