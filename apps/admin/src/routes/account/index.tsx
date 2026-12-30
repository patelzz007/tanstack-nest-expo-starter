import { ProfileForm } from "@repo/auth/web/profile-form";
import { routeHead } from "@repo/seo";
import { createFileRoute, useLocation } from "@tanstack/react-router";
import { type ReactElement, useMemo } from "react";

import { AccountHeading } from "../../features/auth/account-shell";
import { accountOutcomes, useAccountCommands } from "../../features/auth/application/account-commands";
import { useAccountNavigator } from "../../features/auth/use-account-navigator";
import { accountPage } from "../../lib/pages";
import { SITE } from "../../lib/site";

export const Route = createFileRoute("/account/")({
  head: () => routeHead(SITE, accountPage()),
  component: Profile,
});

/** The admin's name and email address. Admins do not delete their own accounts: another admin removes them. */
function Profile(): ReactElement {
  const { user } = Route.useRouteContext({ select: (context) => context.account });
  const commands = useAccountCommands();
  const navigator = useAccountNavigator();
  const href = useLocation({ select: (location) => location.href });
  const outcomes = useMemo(() => accountOutcomes(navigator, href), [navigator, href]);

  return (
    <>
      <AccountHeading title="Account" description="Your name and the email address you sign in to admin with." />
      <ProfileForm
        user={user}
        updateProfile={commands.updateProfile}
        onDone={outcomes.onSessionChange}
        onSignedOut={outcomes.onSignedOut}
      />
    </>
  );
}
