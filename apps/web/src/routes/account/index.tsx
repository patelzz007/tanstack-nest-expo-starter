import { DeleteAccountDialog } from "@repo/auth/web/delete-account-dialog";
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

/** The name and email address of the account, and deleting it. */
function Profile(): ReactElement {
  const { user } = Route.useRouteContext({ select: (context) => context.account });
  const commands = useAccountCommands();
  const navigator = useAccountNavigator();
  const href = useLocation({ select: (location) => location.href });
  const outcomes = useMemo(() => accountOutcomes(navigator, href), [navigator, href]);

  return (
    <>
      <AccountHeading title="Account" description="Your name and email address, and what to do with the account." />
      <ProfileForm
        user={user}
        updateProfile={commands.updateProfile}
        onDone={outcomes.onSessionChange}
        onSignedOut={outcomes.onSignedOut}
      />
      <DeleteAccountDialog deleteAccount={commands.deleteAccount} onDone={outcomes.onEnded} onSignedOut={outcomes.onSignedOut} />
    </>
  );
}
