import { ProfileForm } from "@repo/auth/web/profile-form";
import type { SessionUser } from "@repo/contracts";
import type { ReactElement } from "react";

import { useAccountCommands } from "./application/account-commands";
import { AccountHeading } from "./components/account-shell";
import { useAccountOutcomes } from "./hooks/use-account-outcomes";

export interface AccountScreenProps {
  /** The admin signed in, as the account route's guard read it. */
  readonly user: SessionUser;
}

/**
 * The admin's name, and the email address they sign in with, which only another admin changes. Admins do not delete
 * their own accounts either: another admin removes them.
 */
export function AccountScreen({ user }: AccountScreenProps): ReactElement {
  const commands = useAccountCommands();
  const outcomes = useAccountOutcomes();

  return (
    <>
      <AccountHeading title="Account" description="Your name and the email address you sign in to admin with." />
      <ProfileForm
        user={user}
        updateProfile={commands.updateProfile}
        onDone={outcomes.onSessionChange}
        onSignedOut={outcomes.onSignedOut}
        // Admin has no page to open the link a new address is sent, so the address is changed by another admin.
        emailReadOnly
        labels={{ emailReadOnlyHint: "Ask another admin to change the address you sign in with." }}
      />
    </>
  );
}
