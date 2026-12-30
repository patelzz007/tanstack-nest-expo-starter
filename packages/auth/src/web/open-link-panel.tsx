// What a page shows while it opens a link from an email (verify an address, sign in with a magic link): it runs the
// app's action once, in the browser, says so while it waits, and hands the step on: signed in, a two-factor code to ask
// for, or an expired link, which the app shows with a way to ask for a new one. If the server cannot be reached the
// panel says so and offers to try again. It runs in the browser only because signing in writes the session there.
// Someone already signed in is asked first, because the link signs in with the account it was sent to, which may be
// another one: the panel opens it only on "Continue", and "Stay signed in as …" goes back to the app.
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
  /** Why someone already signed in is asked first, naming their address. */
  readonly signedInAs: (email: string) => string;
  readonly continue: string;
  readonly stay: (email: string) => string;
}

export const OPEN_LINK_PANEL_COPY: OpenLinkPanelCopy = {
  opening: "Opening your link…",
  retry: "Try again",
  signedInAs: (email: string): string =>
    `You are signed in as ${email}. Opening this link signs you in with the account it was sent to.`,
  continue: "Continue",
  stay: (email: string): string => `Stay signed in as ${email}`,
};

/** Who is signed in already, if anyone, and what staying signed in as them does. Both or neither. */
export type OpenLinkSignedIn =
  | { readonly signedInAs?: undefined; readonly onStaySignedIn?: undefined }
  | {
      /** The address of the session there is now. */
      readonly signedInAs: string;
      /** "Stay signed in as …": the app leaves the link unopened, for example by going home. */
      readonly onStaySignedIn: () => void;
    };

export type OpenLinkPanelProps = OpenLinkSignedIn & {
  readonly actions: OpenLinkActions;
  /** `go`, `twoFactor` or `linkExpired`. */
  readonly onNextStep: (step: AuthStep) => void;
  readonly copy?: Partial<OpenLinkPanelCopy>;
};

/** Opens the link once on arrival (or once someone signed in says to), and again only when asked to after a failure. */
export function OpenLinkPanel({ actions, onNextStep, copy, signedInAs, onStaySignedIn }: OpenLinkPanelProps): JSX.Element {
  const text: OpenLinkPanelCopy = { ...OPEN_LINK_PANEL_COPY, ...copy };
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(signedInAs === undefined);
  const { run } = useAuthCommand<"open">(
    { show: ({ message }: SubmitError): void => setError(message), clear: (): void => setError(null) },
    onNextStep,
  );
  // A link works once: opening it a second time, as a development re-render would, must not happen.
  const opened = useRef(false);

  useEffect((): void => {
    if (!confirmed || opened.current) return;
    opened.current = true;
    void run("open", actions.open);
  }, [confirmed, run, actions.open]);

  if (!confirmed && signedInAs !== undefined) {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-center text-sm text-muted-foreground">{text.signedInAs(signedInAs)}</p>
        <Button size="lg" className="w-full" onClick={(): void => setConfirmed(true)}>
          {text.continue}
        </Button>
        <Button variant="outline" size="lg" className="w-full bg-card" onClick={onStaySignedIn}>
          {text.stay(signedInAs)}
        </Button>
      </div>
    );
  }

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
