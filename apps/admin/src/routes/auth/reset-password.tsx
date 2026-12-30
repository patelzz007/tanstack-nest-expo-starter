import { ResetPasswordForm } from "@repo/auth/web/reset-password-form";
import { routeHead } from "@repo/seo";
import { Button } from "@repo/ui/components/button";
import { createFileRoute, Link } from "@tanstack/react-router";
import { KeyRoundIcon, LinkIcon } from "lucide-react";
import { type ReactElement, useState } from "react";

import { useResetPasswordCommands } from "../../features/auth/application/auth-commands";
import { type AuthStep, linkExpiredMessage, useFollowStep } from "../../features/auth/application/auth-steps";
import { TokenSearchSchema } from "../../features/auth/auth-search";
import { AuthHeading, BackToSignIn } from "../../features/auth/auth-shell";
import { useAuthNavigator } from "../../features/auth/use-auth-navigator";
import { resetPasswordPage, withoutReferrer } from "../../lib/pages";
import { SITE } from "../../lib/site";

export const Route = createFileRoute("/auth/reset-password")({
  validateSearch: TokenSearchSchema,
  // The address carries the link's token, which no other site should see.
  head: () => withoutReferrer(routeHead(SITE, resetPasswordPage())),
  component: ResetPassword,
});

/**
 * Choosing a new password from the emailed link, then signing in with it. Anyone may open the link, signed in or not:
 * it is the email's owner who asked for it.
 */
function ResetPassword(): ReactElement {
  const { token, returnTo } = Route.useSearch();

  return token === undefined ? (
    <LinkExpired message={linkExpiredMessage()} returnTo={returnTo} />
  ) : (
    <NewPassword token={token} returnTo={returnTo} />
  );
}

/** The form, for a link with a token. */
function NewPassword({ token, returnTo }: { readonly token: string; readonly returnTo: string | undefined }): ReactElement {
  const commands = useResetPasswordCommands(token);
  const followStep = useFollowStep(useAuthNavigator(), returnTo);
  const [expired, setExpired] = useState<string | null>(null);

  /** An expired link replaces the form with a way to ask for a new one; every other step is followed. */
  const onNextStep = (step: AuthStep): void => {
    if (step.kind === "linkExpired") setExpired(step.message);
    else followStep(step);
  };

  if (expired !== null) return <LinkExpired message={expired} returnTo={returnTo} />;

  return (
    <>
      <AuthHeading
        icon={<KeyRoundIcon className="text-info" />}
        title="Choose a new password"
        description="You will be signed out on your other devices."
      />
      <ResetPasswordForm actions={commands} onNextStep={onNextStep} />
      <BackToSignIn returnTo={returnTo} />
    </>
  );
}

/** A link that no longer works, with the way to a new one. */
function LinkExpired({ message, returnTo }: { readonly message: string; readonly returnTo: string | undefined }): ReactElement {
  return (
    <>
      <AuthHeading icon={<LinkIcon className="text-warning" />} title="This link has expired" description={message} />
      <Button size="lg" nativeButton={false} render={<Link to="/auth/forgot-password" search={{ returnTo }} />}>
        Send a new link
      </Button>
      <BackToSignIn returnTo={returnTo} />
    </>
  );
}
