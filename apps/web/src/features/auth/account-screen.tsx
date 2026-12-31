import { DeleteAccountDialog } from "@repo/auth/web/delete-account-dialog";
import { ProfileForm } from "@repo/auth/web/profile-form";
import type { SessionUser } from "@repo/contracts";
import type { ReactElement } from "react";

import { useAccountCommands } from "./application/account-commands";
import { AccountHeading } from "./components/account-shell";
import { useAccountOutcomes } from "./hooks/use-account-outcomes";

export interface AccountScreenProps {
  /** Who is signed in, as the account route's guard read it. */
  readonly user: SessionUser;
}

/** The name and email address of the account, and deleting it. */
export function AccountScreen({ user }: AccountScreenProps): ReactElement {
  const commands = useAccountCommands();
  const outcomes = useAccountOutcomes();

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
