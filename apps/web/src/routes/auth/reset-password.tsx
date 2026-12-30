import type { AuthStep } from "@repo/auth";
import { type ResetPasswordActions, ResetPasswordForm } from "@repo/auth/web/reset-password-form";
import type { ResetPasswordInput } from "@repo/contracts";
import { routeHead } from "@repo/seo";
import { buttonVariants } from "@repo/ui/components/button";
import { createFileRoute, Link } from "@tanstack/react-router";
import { KeyIcon } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";

import { useRecoveryCommands } from "../../features/auth/application/auth-commands";
import { useFollowStep, whenLinkExpired } from "../../features/auth/application/auth-steps";
import { AuthHeading, BackToSignIn } from "../../features/auth/auth-page";
import { TokenSearchSchema } from "../../features/auth/auth-search";
import { LinkExpired } from "../../features/auth/email-pages";
import { useAuthNavigator } from "../../features/auth/use-auth-navigator";
import { authPage, withoutReferrer } from "../../lib/pages";
import { SITE } from "../../lib/site";

/** What the page says for an address that lost its token, as a link cut short in an email app does. */
const INCOMPLETE_LINK = "This link is not complete. Open it from the email again, or ask for a new one.";

// Opened from the reset email, signed in or not: the link is what proves who it is for.
export const Route = createFileRoute("/auth/reset-password")({
  validateSearch: TokenSearchSchema,
  head: () => withoutReferrer(routeHead(SITE, authPage("/auth/reset-password", "Choose a new password"))),
  component: ResetPassword,
});

/** "Send a new reset link", for a link that no longer works: a link, since it leads to another page. */
function AskAgain({ returnTo }: { readonly returnTo: string | undefined }): ReactElement {
  return (
    <Link
      to="/auth/forgot-password"
      search={{ returnTo }}
      className={buttonVariants({ variant: "outline", size: "lg", className: "w-full bg-card" })}
    >
      Send a new reset link
    </Link>
  );
}

/** Choosing a new password from the emailed link; then signing in with it. */
function ResetPassword(): ReactElement {
  const { token, returnTo } = Route.useSearch();
  const [expired, setExpired] = useState<string | null>(null);

  if (token === undefined || expired !== null) {
    return (
      <LinkExpired message={expired ?? INCOMPLETE_LINK} returnTo={returnTo}>
        <AskAgain returnTo={returnTo} />
      </LinkExpired>
    );
  }

  return <NewPassword token={token} returnTo={returnTo} onExpired={setExpired} />;
}

/** The form, with the link's token bound into its command. */
function NewPassword({
  token,
  returnTo,
  onExpired,
}: {
  readonly token: string;
  readonly returnTo: string | undefined;
  readonly onExpired: (message: string) => void;
}): ReactElement {
  const commands = useRecoveryCommands();
  const followStep = useFollowStep(useAuthNavigator(), returnTo);
  const onNextStep = useMemo(() => whenLinkExpired(onExpired, followStep), [followStep, onExpired]);
  const actions = useMemo(
    (): ResetPasswordActions => ({
      resetPassword: (input: ResetPasswordInput): Promise<AuthStep> => commands.resetPassword(token, input),
    }),
    [commands, token],
  );

  return (
    <>
      <AuthHeading
        title="Choose a new password"
        description="You will be signed out on your other devices."
        icon={<KeyIcon className="text-info" />}
      />
      <ResetPasswordForm actions={actions} onNextStep={onNextStep} />
      <BackToSignIn returnTo={returnTo} />
    </>
  );
}
