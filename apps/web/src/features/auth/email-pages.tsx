// What the pages of an emailed link show: the email on its way, the link being opened, and a link that no longer works.
// The verify-email, magic-link and forgot-password pages share them, each with its own words and commands.
import type { AuthStep } from "@repo/auth";
import { type CheckEmailActions, CheckEmailPanel } from "@repo/auth/web/check-email-panel";
import { type OpenLinkActions, OpenLinkPanel } from "@repo/auth/web/open-link-panel";
import type { Email } from "@repo/contracts";
import { useRouteContext } from "@tanstack/react-router";
import { LinkIcon, MailCheckIcon, MailWarningIcon } from "lucide-react";
import { type ReactElement, type ReactNode, useCallback, useMemo, useState } from "react";

import { goTo, placeAfterStaying, useFollowStep, whenLinkExpired } from "./application/auth-steps";
import type { DemoGuide, DemoLinkPurpose } from "./application/demo";
import { AuthHeading, BackToSignIn } from "./auth-page";
import { EmailDemoNote } from "./demo-notes";
import { useAuthNavigator, useAuthNotice, useRegisteredName } from "./use-auth-navigator";

export interface EmailSentProps {
  /** What was sent, such as the message of the step that sent it. */
  readonly message: string;
  /** Sends the email again; absent when the page does not know the address, which then offers no resend. */
  readonly resend?: () => Promise<AuthStep>;
  readonly onNextStep: (step: AuthStep) => void;
  readonly returnTo: string | undefined;
  /** Shown under "Send it again", such as the demo's link. */
  readonly note?: ReactNode;
}

/** "Check your email", with "Send it again" when the page knows the address. */
export function EmailSent({ message, resend, onNextStep, returnTo, note }: EmailSentProps): ReactElement {
  const actions = useMemo((): CheckEmailActions | undefined => (resend === undefined ? undefined : { resend }), [resend]);

  return (
    <>
      <AuthHeading title="Check your email" description={message} icon={<MailCheckIcon className="text-success" />} />
      {actions === undefined ? null : <CheckEmailPanel actions={actions} onNextStep={onNextStep} />}
      {note}
      <BackToSignIn returnTo={returnTo} />
    </>
  );
}

export interface OpeningLinkProps {
  /** The page's heading while the link is opened, such as "Verifying your email". */
  readonly title: string;
  /** Opens the link: the token is bound in. */
  readonly open: () => Promise<AuthStep>;
  readonly onNextStep: (step: AuthStep) => void;
  /** Who is signed in already, if anyone: the link then asks first, as it would sign in with another account. */
  readonly signedIn?: SignedInVisitor | undefined;
}

/** Someone signed in already, and what staying signed in as them does. */
export interface SignedInVisitor {
  readonly email: string;
  readonly onStay: () => void;
  /** The page's question, such as "Sign in with this link?". The panel below it says who is signed in. */
  readonly question: string;
}

/** A link from an email being opened, once, in the browser. */
export function OpeningLink({ title, open, onNextStep, signedIn }: OpeningLinkProps): ReactElement {
  const actions = useMemo((): OpenLinkActions => ({ open }), [open]);

  return (
    <>
      <AuthHeading
        title={signedIn === undefined ? title : signedIn.question}
        description={signedIn === undefined ? "This takes a moment." : "Choose which account to use."}
        icon={<LinkIcon className="text-info" />}
      />
      {signedIn === undefined ? (
        <OpenLinkPanel actions={actions} onNextStep={onNextStep} />
      ) : (
        <OpenLinkPanel actions={actions} onNextStep={onNextStep} signedInAs={signedIn.email} onStaySignedIn={signedIn.onStay} />
      )}
    </>
  );
}

export interface LinkExpiredProps {
  readonly message: string;
  /** Where to ask for a new link, such as "Send a new reset link", when the page has one. */
  readonly children?: ReactNode;
  readonly returnTo: string | undefined;
}

/** A link that has expired or was used already, with the way to ask for a new one. */
export function LinkExpired({ message, children, returnTo }: LinkExpiredProps): ReactElement {
  return (
    <>
      <AuthHeading title="This link no longer works" description={message} icon={<MailWarningIcon className="text-warning" />} />
      {children}
      <BackToSignIn returnTo={returnTo} />
    </>
  );
}

/** Where a visitor is on the way through an emailed link, as the page's search says. */
export interface EmailLinkSearch {
  readonly email?: Email | undefined;
  readonly token?: string | undefined;
  readonly returnTo?: string | undefined;
}

export interface EmailLinkPageProps {
  readonly search: EmailLinkSearch;
  /** The heading while the link is opened, such as "Verifying your email". */
  readonly openingTitle: string;
  /** The heading for someone signed in already, who is asked first, such as "Sign in with this link?". */
  readonly askingTitle: string;
  /** Opens the link of `token`. */
  readonly open: (token: string) => Promise<AuthStep>;
  /** Sends the email to `email` again. */
  readonly resend: (email: Email) => Promise<AuthStep>;
  /** What was sent to `email`, when the step that sent it left no message here, as after a reload. */
  readonly sentMessage: (email: Email) => string;
  /** What to say without an address or a token, such as a link cut short in an email app. */
  readonly withoutAddress: string;
  /** Said after the expired link's message: how to get a new one. */
  readonly askAgain: string;
  /** The demo's facts, which give the link the email would have carried. */
  readonly demo: DemoGuide | undefined;
  readonly demoPurpose: DemoLinkPurpose;
}

/**
 * The page of an emailed link that signs in: with `?email=` the email is on its way and can be sent again; with
 * `?token=` its link is opened, once, and the visitor goes on as the step says, or learns that it no longer works.
 */
export function EmailLinkPage({ search, ...page }: EmailLinkPageProps): ReactElement {
  const { email, token, returnTo } = search;
  const navigator = useAuthNavigator();
  const followStep = useFollowStep(navigator, returnTo);
  const notice = useAuthNotice();
  const name = useRegisteredName();
  const signedInAs = useRouteContext({ from: "__root__", select: (context): string | undefined => context.session?.user.email });
  const signedIn = useMemo(
    (): SignedInVisitor | undefined =>
      signedInAs === undefined
        ? undefined
        : {
            email: signedInAs,
            onStay: (): void => goTo(navigator, placeAfterStaying(returnTo)),
            question: page.askingTitle,
          },
    [signedInAs, navigator, returnTo, page.askingTitle],
  );
  const [expired, setExpired] = useState<string | null>(null);
  const onNextStep = useMemo(() => whenLinkExpired(setExpired, followStep), [followStep]);

  if (expired !== null) return <LinkExpired message={`${expired} ${page.askAgain}`} returnTo={returnTo} />;
  if (token !== undefined) {
    return <BoundOpening title={page.openingTitle} token={token} open={page.open} onNextStep={onNextStep} signedIn={signedIn} />;
  }
  if (email === undefined) return <EmailSent message={page.withoutAddress} onNextStep={onNextStep} returnTo={returnTo} />;

  return (
    <BoundSent
      email={email}
      message={notice ?? page.sentMessage(email)}
      resend={page.resend}
      onNextStep={onNextStep}
      returnTo={returnTo}
      note={<EmailDemoNote demo={page.demo} purpose={page.demoPurpose} email={email} name={name} />}
    />
  );
}

/** `OpeningLink` with the token bound into its command. */
function BoundOpening({
  token,
  open,
  ...props
}: Omit<OpeningLinkProps, "open"> & {
  readonly token: string;
  readonly open: (token: string) => Promise<AuthStep>;
}): ReactElement {
  const openThis = useCallback((): Promise<AuthStep> => open(token), [open, token]);

  return <OpeningLink open={openThis} {...props} />;
}

/** `EmailSent` with the address bound into "Send it again". */
function BoundSent({
  email,
  resend,
  ...props
}: Omit<EmailSentProps, "resend"> & {
  readonly email: Email;
  readonly resend: (email: Email) => Promise<AuthStep>;
}): ReactElement {
  const resendThis = useCallback((): Promise<AuthStep> => resend(email), [resend, email]);

  return <EmailSent resend={resendThis} {...props} />;
}
