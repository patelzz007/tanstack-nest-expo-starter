// What a page shows while it opens a link from an email (verify an address, sign in with a magic link): it runs the
// app's action once, in the browser, says so while it waits, and hands the step on: signed in, a two-factor code to ask
// for, or an expired link, which the app shows with a way to ask for a new one. If the server cannot be reached the
// panel says so and offers to try again. It runs in the browser only because signing in writes the session there.
import { Alert, AlertDescription } from "@repo/ui/components/alert";
import { Button } from "@repo/ui/components/button";
import { Spinner } from "@repo/ui/components/spinner";
import { type JSX, useEffect, useRef, useState } from "react";

import type { AuthStep } from "../application/auth-step";
import { useAuthCommand } from "./auth-command";
import type { SubmitError } from "./form-feedback";

/** What the panel asks the app to do; the link's token is already bound in. */
export interface OpenLinkActions {
  /** `verifyEmail` or `signInWithMagicLink` for the token. */
  readonly open: () => Promise<AuthStep>;
}

/** The panel's own words. */
export interface OpenLinkPanelCopy {
  /** While the link is being opened, such as "Signing you in…". */
  readonly opening: string;
  readonly retry: string;
}

export const OPEN_LINK_PANEL_COPY: OpenLinkPanelCopy = { opening: "Opening your link…", retry: "Try again" };

export interface OpenLinkPanelProps {
  readonly actions: OpenLinkActions;
  /** `go`, `twoFactor` or `linkExpired`. */
  readonly onNextStep: (step: AuthStep) => void;
  readonly copy?: Partial<OpenLinkPanelCopy>;
}

/** Opens the link once on arrival, and again only when asked to after a failure. */
export function OpenLinkPanel({ actions, onNextStep, copy }: OpenLinkPanelProps): JSX.Element {
  const text: OpenLinkPanelCopy = { ...OPEN_LINK_PANEL_COPY, ...copy };
  const [error, setError] = useState<string | null>(null);
  const { run } = useAuthCommand<"open">(
    { show: ({ message }: SubmitError): void => setError(message), clear: (): void => setError(null) },
    onNextStep,
  );
  // A link works once: opening it a second time, as a development re-render would, must not happen.
  const opened = useRef(false);

  useEffect((): void => {
    if (opened.current) return;
    opened.current = true;
    void run("open", actions.open);
  }, [run, actions.open]);

  if (error === null) {
    return (
      <p role="status" className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
        <Spinner aria-hidden className="size-4" />
        {text.opening}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <Alert variant="destructive" size="sm">
        <AlertDescription>{error}</AlertDescription>
      </Alert>
      <Button variant="outline" size="lg" className="w-full bg-card" onClick={(): void => void run("open", actions.open)}>
        {text.retry}
      </Button>
    </div>
  );
}
