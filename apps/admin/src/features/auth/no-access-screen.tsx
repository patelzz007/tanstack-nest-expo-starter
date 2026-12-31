import { Alert, AlertDescription } from "@repo/ui/components/alert";
import { Button, buttonVariants } from "@repo/ui/components/button";
import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { useSignOut } from "./application/auth-commands";
import { AuthHeading } from "./components/auth-shell";
import { useGoTo } from "./hooks/use-follow-step";

export interface NoAccessScreenProps {
  /** The address of the account that is signed in, so the person sees which one was refused. */
  readonly email: string;
  /** The admin page that was refused, to return to after signing in with another account. */
  readonly returnTo: string | undefined;
}

/**
 * Tells someone signed in without the admin role that this account cannot open the admin app, and lets them sign out
 * to use another. The public component showcase stays open to them.
 */
export function NoAccessScreen({ email, returnTo }: NoAccessScreenProps): ReactElement {
  const { signOut, isPending, error } = useSignOut(returnTo, useGoTo());

  return (
    <>
      <AuthHeading
        title="This account has no admin access"
        description={
          <>
            You are signed in as <span className="font-medium text-foreground">{email}</span>, which cannot open the admin app.
            Sign out to use an admin account, or ask an admin to invite you.
          </>
        }
      />
      {error === undefined ? null : (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <div className="flex flex-col gap-3">
        <Button size="lg" loading={isPending} onClick={(): void => void signOut()}>
          Sign out
        </Button>
        <Link to="/components" className={buttonVariants({ variant: "outline", size: "lg" })}>
          Browse components
        </Link>
      </div>
    </>
  );
}
