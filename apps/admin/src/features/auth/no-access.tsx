import { Alert, AlertDescription } from "@repo/ui/components/alert";
import { Button } from "@repo/ui/components/button";
import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { useSignOut } from "./application/auth-commands";
import { useAuthNavigation } from "./use-auth-navigation";

export interface NoAccessProps {
  /** The address of the account that is signed in, so the person sees which one was refused. */
  readonly email: string;
  /** The admin page that was refused, to return to after signing in with another account. */
  readonly returnTo: string | undefined;
}

/**
 * Tells someone signed in without the admin role that this account cannot open the admin app, and lets them sign out
 * to use another. The public component showcase stays open to them.
 */
export function NoAccess({ email, returnTo }: NoAccessProps): ReactElement {
  const { signOut, isPending, error } = useSignOut(returnTo, useAuthNavigation());

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col justify-center gap-4 p-6">
      <h1 className="text-2xl font-semibold">This account has no admin access</h1>
      <p className="text-muted-foreground">
        You are signed in as <span className="font-medium text-foreground">{email}</span>, which cannot open the admin app. Sign
        out to use an admin account, or ask an admin to invite you.
      </p>
      {error === undefined ? null : (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button loading={isPending} onClick={(): void => void signOut()}>
          Sign out
        </Button>
        <Button nativeButton={false} variant="outline" render={<Link to="/components" />}>
          Browse components
        </Button>
      </div>
    </main>
  );
}
