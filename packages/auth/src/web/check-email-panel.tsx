// What a page shows once an email is on its way (to verify an address, sign in with a link or reset a password): a
// "Send it again" button and what sending again answered. The page's heading and the step's message above it ("We sent a
// link to …") are the app's, as are its links. A new email changes nothing on the page, so the panel says so itself
// rather than handing the step on; anything else (there is nothing else today) goes to `onNextStep`.
import { Alert, AlertDescription } from "@repo/ui/components/alert";
import { Button } from "@repo/ui/components/button";
import { type JSX, useState } from "react";

import type { AuthStep } from "../application/auth-step";
import { useAuthCommand } from "./auth-command";
import type { SubmitError } from "./form-feedback";

/** What the panel can ask the app to do; the address is already bound in. */
export interface CheckEmailActions {
  /** Sends the email again: `resendVerification`, `requestMagicLink` or `requestPasswordReset` for the address. */
  readonly resend: () => Promise<AuthStep>;
}

/** The panel's own words. */
export interface CheckEmailPanelCopy {
  readonly resend: string;
  readonly resending: string;
}

export const CHECK_EMAIL_PANEL_COPY: CheckEmailPanelCopy = { resend: "Send it again", resending: "Sending…" };

export interface CheckEmailPanelProps {
  readonly actions: CheckEmailActions;
  /** Any step other than `checkEmail` (shown here) and `error`. */
  readonly onNextStep: (step: AuthStep) => void;
  readonly copy?: Partial<CheckEmailPanelCopy>;
}

/** "Send it again", with the answer under it: sent again, too many tries, or the server out of reach. */
export function CheckEmailPanel({ actions, onNextStep, copy }: CheckEmailPanelProps): JSX.Element {
  const text: CheckEmailPanelCopy = { ...CHECK_EMAIL_PANEL_COPY, ...copy };
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const { pending, run } = useAuthCommand<"resend">(
    {
      show: ({ message }: SubmitError): void => setError(message),
      clear: (): void => {
        setSent(null);
        setError(null);
      },
    },
    (step: AuthStep): void => {
      if (step.kind === "checkEmail") setSent(step.message);
      else onNextStep(step);
    },
  );

  return (
    <div className="flex flex-col gap-4">
      {error === null ? null : (
        <Alert variant="destructive" size="sm">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <Button
        variant="outline"
        size="lg"
        className="w-full bg-card"
        loading={pending !== null}
        onClick={(): void => void run("resend", actions.resend)}
      >
        {pending === null ? text.resend : text.resending}
      </Button>
      {/* Always there, so that a screen reader announces what appears in it. */}
      <p role="status" className="text-center text-sm text-muted-foreground">
        {sent}
      </p>
    </div>
  );
}
