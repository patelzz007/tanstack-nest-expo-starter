// The note under an auth form while the mock gateway stands in for the API (#41 removes it): which demo addresses do
// what, the one demo password, and, where an email would have been sent, the link it would contain. Nothing here is a
// real credential. The app passes the demo data from its infrastructure, the only place that may name the mock, so this
// kit does not depend on the mock either.
import { type JSX, type ReactNode, useId } from "react";

/** One line of the note: an address to type, and what it does. */
export interface DemoNoteScenario {
  readonly email: string;
  readonly result: string;
}

/** The note's own words. */
export interface DemoNoteCopy {
  readonly title: string;
  /** The sentence around the demo password. */
  readonly password: (password: ReactNode) => ReactNode;
  /** Over the list of addresses. */
  readonly scenarios: string;
  /** Before the link, where an email would have been sent. */
  readonly noEmail: string;
  readonly openLink: string;
}

export const DEMO_NOTE_COPY: DemoNoteCopy = {
  title: "Demo mode",
  password: (password: ReactNode): ReactNode => <>Every demo account uses the password {password}.</>,
  scenarios: "Try these addresses:",
  noEmail: "No email is sent in the demo.",
  openLink: "Open the link",
};

export interface DemoNoteProps {
  /** The addresses to list; none leaves the list out. */
  readonly scenarios?: readonly DemoNoteScenario[];
  /** The demo password; none leaves its sentence out. */
  readonly password?: string;
  /** Where the email that was not sent would lead, such as `/auth/verify-email?token=…`; a plain link, so the page loads as from an email. */
  readonly linkHref?: string;
  /** Whether the note starts open. Closed, it is one line under the form. */
  readonly defaultOpen?: boolean;
  readonly copy?: Partial<DemoNoteCopy>;
}

/** A note, closed by default, saying how to try every state of the screens against the mock. */
export function DemoNote({ scenarios = [], password, linkHref, defaultOpen = false, copy }: DemoNoteProps): JSX.Element {
  const text: DemoNoteCopy = { ...DEMO_NOTE_COPY, ...copy };
  const listId = useId();

  return (
    <details
      open={defaultOpen}
      data-slot="demo-note"
      className="rounded-lg border border-dashed border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground"
    >
      <summary className="cursor-pointer font-medium text-foreground marker:text-muted-foreground">{text.title}</summary>
      <div className="mt-3 flex flex-col gap-3">
        {password === undefined ? null : (
          <p>
            {text.password(<code className="rounded bg-muted px-1 py-0.5 font-mono text-xs text-foreground">{password}</code>)}
          </p>
        )}
        {scenarios.length === 0 ? null : (
          <div className="flex flex-col gap-1.5">
            <p id={listId}>{text.scenarios}</p>
            <ul aria-labelledby={listId} className="flex flex-col gap-1.5">
              {scenarios.map(({ email, result }: DemoNoteScenario): JSX.Element => (
                <li key={email} className="flex flex-col">
                  <code className="font-mono text-xs break-all text-foreground">{email}</code>
                  <span className="text-xs">{result}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {linkHref === undefined ? null : (
          <p>
            {text.noEmail}{" "}
            <a href={linkHref} className="font-medium text-link underline-offset-4 hover:underline">
              {text.openLink}
            </a>
          </p>
        )}
      </div>
    </details>
  );
}
